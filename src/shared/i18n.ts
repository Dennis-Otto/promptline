/**
 * The languages of the interface, English and German, as the concept decides: every
 * text that the user sees, in the page and in the main process, with `{name}` for the
 * values that a text takes. The German dictionary has the type of the English one, so
 * that the compiler names a text that it lacks.
 */

export const LANGUAGES = ["system", "en", "de"] as const;
export type Language = (typeof LANGUAGES)[number];
export type Locale = "en" | "de";

const EN = {
  // The window and its title bar.
  "window.canvas": "Canvas",
  "window.canvasHelp":
    "Tab selects the next object, the arrow keys move it, F6 goes on to the next part of the window.",
  "window.edit": "Edit",
  "window.view": "View",
  "window.menu": "Menu",
  "window.undo": "Undo",
  "window.redo": "Redo",
  "window.undoKeys": "Undo ({keys})",
  "window.redoKeys": "Redo ({keys})",
  "window.zoomOut": "Zoom out",
  "window.zoomFit": "Fit the artboard",
  "window.zoomIn": "Zoom in",
  "window.settings": "Settings",
  "window.sidebar": "Sidebar",
  "window.resizeSidebar": "Drag to make the sidebar wider or narrower",
  "fonts.kind": "Fonts",
  "fonts.font": "Font",
  "fonts.load": "Load a font file…",
  "fonts.document": "In this document",
  "fonts.app": "With Promptline",
  "fonts.singleLine": "Single-line, to engrave lines",
  "fonts.system": "On this computer",
  "fonts.reading": "Reading the fonts of this computer…",
  "fonts.unread": "{file} couldn't be read.",
  "fonts.tooLarge": "{file} is larger than {most} MB.",
  "fonts.noFont":
    "{file} is no font that Promptline reads: TrueType, OpenType or WOFF.",
  "fonts.lacksBox":
    "The font {font} has no {characters} and draws an empty box instead, which the machine makes too. Another font may have it.",
  "fonts.lacksGap":
    "The font {font} has no {characters} and leaves a gap there. Another font may have it.",
  "window.toggleSidebar": "Show or hide the sidebar",
  "window.untitled": "Untitled",
  "file.sampleName": "Sample Project",
  "number.point": ".",
  "tabs.documents": "Documents",
  "tabs.new": "New Tab",
  "tabs.close": "Close Tab",
  "tabs.closeNamed": "Close {name}",
  "tabs.next": "Next Tab",
  "tabs.previous": "Previous Tab",
  "tabs.reopen": "Reopen Closed Tab",
  "tabs.duplicate": "Duplicate Tab",
  "tabs.closeOthers": "Close Other Tabs",
  "tabs.edited": "Edited",
  "tabs.kept": "This project stays open for now",
  "tabs.keptWhy": "A device is still bringing its photo or scan into it.",
  "tabs.opensLater":
    "The project opens in a tab of its own once the work in this one is done.",
  "window.edited": "{name} — Edited",
  // The tools.
  "tools.tools": "Tools",
  "shortcuts.title": "Keyboard Shortcuts",
  "shortcuts.close": "Close the shortcuts",
  "shortcuts.file": "File",
  "shortcuts.edit": "Edit",
  "shortcuts.view": "View",
  "shortcuts.nudge": "Nudge the selection",
  "shortcuts.nudgeFar": "Nudge it further",
  "shortcuts.escape": "Cancel, or clear the selection",
  "shortcuts.fields": "Fields",
  "shortcuts.step": "Step a number by 1",
  "shortcuts.stepFar": "Step a number by 10",
  "shortcuts.stepFine": "Step a number by 0.1",
  "shortcuts.formula": "Begin a formula, which lists the parameters",
  "shortcuts.enter": "Take the value, so that the next undo takes it back",
  "shortcuts.cancelPick": "Give up choosing a side, a curve or an object",
  "shortcuts.zoom": "Zoom",
  "shortcuts.pan": "Pan",
  "shortcuts.nextPart": "Go to the next part of the window",
  "shortcuts.previousPart": "Go to the previous part of the window",
  "shortcuts.wheel": "Wheel",
  "shortcuts.middle": "Middle button",
  "shortcuts.spaceDrag": "Space + drag",
  "shortcuts.delete": "Delete",
  "shortcuts.pageUp": "Page Up",
  "shortcuts.pageDown": "Page Down",
  "tools.select": "Select",
  "tools.pen": "Pen",
  "tools.rectangle": "Rectangle",
  "tools.ellipse": "Ellipse",
  "tools.text": "Text",
  "tools.hand": "Hand",
  "tools.add": "Add a shape, a QR code or a picture",
  "tools.measure": "Measure",
  "status.measured":
    "The distance and the angle that the tool Measure measured",
  "tools.withKey": "{tool} ({key})",
  // The status bar.
  "status.status": "Status",
  "status.pointer": "The position of the pointer on the artboard",
  "status.zoom": "The zoom, where 100 % is the real size",
  "status.zoomField": "Zoom in percent",
  "status.zoomLevels": "Zoom levels",
  "status.zoomSelection": "Fit the selection",
  "status.showGrid": "Show the grid",
  "status.spacing": "The spacing of the grid",
  "status.auto": "Auto",
  "status.snap": "Snap to the grid",
  "status.outline": "Outline view",
  "status.showPhoto": "Show the photo or scan",
  "status.showFound":
    "Show the material detection: the material found, where it can be lasered or printed, and its holders",
  // The sidebar and its panels.
  "panels.panels": "Panels",
  "panels.chat": "Chat",
  "panels.layers": "Layers",
  "panels.inspector": "Inspector",
  "panels.history": "History",
  "panels.features": "Features",
  "features.empty":
    "Nothing parametric yet. Shapes and parts of the + menu, formulas, constraints and objects that follow others show here, in the order they are made.",
  "features.parameters": "Parameters",
  "features.objects": "Objects",
  "features.usedBy": "used by {count}",
  "features.box": "panel of {name}",
  "features.reads": "reads {names}",
  "features.constraints": "constraints: {count}",
  "features.follows": "follows {name}",
  "features.centres": "centred on {name}",
  "features.along": "along {name}",
  "features.radius": "radius of {name}",
  "features.pin": "pinned on {name}",
  "features.select": "Select {name}",
  "history.start": "Opened",
  "history.you": "You",
  "history.goTo": "Go back or forward to “{label}”",
  "history.more": "Show {count} more {count:step|steps}",
  "history.keep": "Keep a checkpoint",
  "history.keepHint":
    "Keeps the drawing as it is now under a name, to come back to it in one step",
  "history.checkpointName": "Checkpoint {count}",
  "history.checkpoint": "Checkpoint",
  "history.backTo":
    "Go back to the checkpoint “{name}”, as one step that undo takes back",
  "history.heights":
    "Go back or forward to “{label}”, and show on the canvas where the red dot measured",
  "chat.intro":
    "Describe what to draw, and Claude Code or Codex draws it on the canvas.",
  "chat.plan":
    "Claude Code and Codex work with your own plans, through the tools of Promptline, and look things up on the web where you ask.",
  "chat.message": "Message",
  "chat.placeholder": "A box of 10 × 8 cm…",
  "chat.send": "Send",
  "chat.stop": "Stop",
  "chat.steerPlaceholder":
    "Write in between: the agent reads it at its next step…",
  "chat.steerWaiting": "Read at the next step",
  "chat.steered": "Written while the agent worked",
  "chat.find": "Search the chat",
  "chat.toEnd": "Go to the newest message",
  "chat.findNone": "No match",
  "chat.findCount": "{at} of {count}",
  "chat.findEarlier": "Earlier match",
  "chat.findLater": "Later match",
  "chat.media": "Pictures and PDFs",
  "chat.mediaTitle": "Pictures and PDFs of the chat",
  "chat.mediaNone": "The chat made no pictures or PDFs yet.",
  "chat.mediaPictures": "Pictures ({count})",
  "chat.mediaFiles": "PDFs and files ({count})",
  "chat.mediaOlderOne": "1 older version",
  "chat.mediaOlder": "{count} older versions",
  "chat.mediaShow": "Show picture {number}",
  "chat.mediaAll": "All",
  "chat.mediaDone": "Done",
  "chat.showInChat": "Show in Chat",
  "chat.drawOn": "Draw on It",
  "chat.copy": "Copy",
  "chat.picture": "Picture {number} of {count}",
  "chat.slidePrevious": "Previous picture",
  "chat.slideNext": "Next picture",
  "chat.keepPicture": "Keep in the Chat",
  "chat.placePicture": "Place on the Canvas",
  "chat.chosenPicture": "The picture chosen",
  "chat.slideTitle": "{count} drafts – choose one",
  "chat.slideTitleOne": "A new picture",
  "chat.slideChosen": "Draft {number} chosen",
  "chat.slideChosenOne": "Picture chosen",
  "chat.slideOthers": "Show All",
  "chat.slideFold": "Fold",
  "chat.choosePicture": "Use This One",
  "chat.choicePrompt": "Take draft {number}.",
  "chat.choicePromptOne": "Take this picture.",
  "chat.choiceChip": "Draft {number}",
  "chat.dictate": "Dictate",
  "speech.end": "Done speaking",
  "speech.discard": "Discard",
  "speech.keys": "Enter: done, Esc: discard",
  "speech.starting": "Starting the microphone…",
  "speech.listening": "Listening…",
  "speech.writing": "Writing it down…",
  "speech.ask": "Download the speech recognition?",
  "speech.askDetail":
    "Promptline writes down what you say here on the computer, without a service. For that it loads Whisper, the free speech recognition of OpenAI, once: {megabytes} MB from huggingface.co. Nothing that you say leaves the computer.",
  "speech.askLoad": "Download",
  "speech.look.download": "Loading Whisper, the speech recognition, once",
  "speech.look.ready": "You can dictate now",
  "speech.look.readyHint": "Click the microphone beside the message and speak",
  "speech.look.nothing": "Nothing heard",
  "speech.look.nothingHint":
    "Check in the system which microphone is in use, and how loud it is",
  "speech.look.failed": "Nothing written",
  "speech.why.denied":
    "Promptline may not use the microphone: allow it in the privacy settings of the system.",
  "speech.why.missing": "No microphone is connected.",
  "speech.why.busy": "Another program is using the microphone.",
  "chat.sketch": "Sketch",
  "sketch.title": "Sketch",
  "sketch.tools": "Tools of the sketch",
  "sketch.pen": "Pen",
  "sketch.line": "Line",
  "sketch.rect": "Rectangle",
  "sketch.ellipse": "Ellipse",
  "sketch.text": "Text",
  "sketch.dimension": "Dimension",
  "sketch.eraser": "Eraser",
  "sketch.thin": "Thin",
  "sketch.medium": "Medium",
  "sketch.thick": "Thick",
  "sketch.black": "Black",
  "sketch.red": "Red",
  "sketch.blue": "Blue",
  "sketch.green": "Green",
  "sketch.undo": "Undo",
  "sketch.clear": "Clear",
  "sketch.ground": "Background",
  "sketch.drawing": "Drawing",
  "sketch.blank": "Blank",
  "sketch.place": "What shows behind the sketch",
  "sketch.picture": "Picture",
  "sketch.dropAsk": "Throw this sketch away?",
  "sketch.dropDetail":
    "It isn't in the message yet, and nothing brings it back.",
  "sketch.drop": "Throw Away",
  "region.dropAsk": "Throw away what you painted?",
  "region.dropDetail":
    "The picture stays as it is, and nothing brings the painted part back.",
  "sketch.bed": "Photo of the bed",
  "sketch.pictures": "Pictures of the chat",
  "sketch.pictureNumber": "Picture {number}",
  "sketch.textHint": "Text",
  "sketch.valueHint": "Value, such as 30 mm",
  "sketch.view": "What the canvas shows",
  "sketch.paper": "Paper of the sketch",
  "sketch.send": "Add to Chat",
  "sketch.file": "Sketch",
  "region.title": "Change only this",
  "region.tools": "Tools for marking",
  "region.brush": "Brush",
  "region.lasso": "Lasso",
  "region.eraser": "Eraser",
  "region.paper": "The picture: mark what changes",
  "region.hint":
    "Mark the spot with the brush or the lasso. Everything outside stays exactly as it is.",
  "region.prompt": "What changes there?",
  "region.send": "Change",
  "region.gone": "That picture isn't in the chat any more.",
  "region.png": "Only a PNG picture can have one spot changed.",
  "region.mask": "The marked spot couldn't be read. Mark it again.",
  "region.empty": "Mark the spot that changes first.",
  "chat.tool.generate_pictures": "Make pictures",
  "chat.tool.make_wrap_picture": "Make a picture round a cup",
  "chat.tool.wait_for_pictures": "Wait for the pictures",
  "chat.tool.wait_for_solidcraft": "Wait for SolidCraft",
  "chat.tool.cancel_pictures": "Cancel pictures",
  "chat.tool.set_style_reference": "Set the style of the project",
  "chat.tool.change_picture_region": "Change one spot of a picture",
  "chat.tool.upscale_picture": "Make a picture sharp",
  "chat.tool.bring_picture_to_500_ppi": "Bring a picture to 500 PPI",
  "chat.tool.show_pictures": "Look at pictures",
  "chat.tool.check_document": "Check for the machine",
  "chat.tool.acknowledge_findings": "Leave findings as they are",
  "chat.tool.reserve_area": "Keep an area free",
  "chat.tool.personalize_picture": "Make the design anew for other names",
  "chat.tool.order_cuts": "Order the cuts",
  "chat.tool.outline_pieces": "Outline the pieces as paths",
  "chat.tool.set_guides": "Set guides",
  "chat.tool.export_svg": "Export as SVG",
  "chat.tool.set_material": "Set the material",
  "chat.tool.make_series": "Make a series",
  "chat.tool.personalize_design": "Personalise for names",
  "chat.tool.add_registration_marks": "Add registration marks",
  "chat.tool.make_sticker": "Make a sticker",
  "chat.tool.add_weeding": "Weed a design",
  "chat.tool.add_sticker_sheet": "Fill a sticker sheet",
  "chat.tool.add_peel_tabs": "Add peel tabs",
  "chat.tool.estimate_price": "Estimate the price",
  "chat.tool.quote_price": "Make a quote",
  "chat.tool.list_steps": "List the steps of the devices",
  "chat.tool.set_step": "Set a step",
  "chat.tool.open_step_in_xtool": "Open a step in xTool Studio",
  "chat.tool.measure_device_offset": "Measure the offset between devices",
  "chat.tool.add_part": "Add a part",
  "chat.tool.add_puzzle": "Add a jigsaw puzzle",
  "chat.tool.add_dimensions": "Add dimensions",
  "chat.tool.measure": "Measure",
  "chat.tool.make_material_test": "Make a material test",
  "chat.tool.make_kerf_test": "Make a kerf test",
  "chat.tool.apply_kerf": "Bring the design to the kerf",
  "chat.tool.move_layer": "Move a layer",
  "chat.tool.remove_layer": "Remove a layer",
  "chat.tool.align_objects": "Align objects",
  "chat.tool.repeat_objects": "Repeat objects",
  "chat.tool.nest_objects": "Nest parts",
  "chat.tool.list_plates": "List the plates",
  "chat.tool.show_plate": "Show a plate",
  "chat.tool.set_plate_machine": "Make a plate on another machine",
  "chat.tool.set_plate_back": "Engrave a plate on both sides",
  "chat.tool.add_plate": "Add a plate",
  "chat.tool.remove_plate": "Remove a plate",
  "chat.tool.name_plate": "Name a plate",
  "chat.tool.open_in_xtool": "Open in xTool Studio",
  "chat.tool.save_xtool_files": "Save xTool files",
  "chat.tool.count_fits": "Count how many more fit",
  "chat.tool.fit_text_in_shape": "Fit a text into a shape",
  "chat.tool.add_stencil_bridges": "Add bridges to the lettering",
  "chat.tool.weld_letters": "Join the letters",
  "chat.tool.add_cake_topper": "Add a cake topper",
  "chat.tool.update_cake_topper": "Change the cake topper",
  "chat.tool.move_objects": "Move objects",
  "chat.tool.group_objects": "Group objects",
  "chat.tool.ungroup": "Ungroup",
  "chat.tool.add_qr_code": "Add a QR code",
  "chat.tool.add_code": "Add a code",
  "chat.tool.make_stamp": "Make a stamp",
  "chat.tool.search_icons": "Search the icons",
  "chat.tool.add_icon": "Add an icon",
  "chat.tool.list_templates": "List my templates",
  "chat.tool.insert_template": "Insert a template",
  "chat.tool.save_template": "Save a template",
  "chat.tool.mark_name": "Mark the name in a design",
  "chat.tool.change_name": "Draw another name in a design",
  "chat.tool.draw_names": "Draw a list of names into a design",
  "chat.tool.review_names": "Look at the names in the design",
  "chat.tool.lay_out_names": "Lay the names onto the plates",
  "chat.tool.rename_template": "Rename a template",
  "chat.tool.start_variants": "Start variants",
  "chat.tool.put_in_variant": "Put into a variant",
  "chat.tool.pick_variant": "Take a variant",
  "chat.tool.constrain_side": "Constrain a side",
  "chat.tool.unconstrain_side": "Free a side",
  "chat.tool.spread_along_side": "Spread along a side",
  "chat.tool.centre_on": "Centre on an object",
  "chat.tool.text_radius_from": "Bend a text by a circle",
  "chat.tool.text_along": "Put a text along a path",
  "chat.tool.join_paths": "Join paths",
  "chat.tool.normalize_paths": "Clean up paths",
  "chat.tool.smooth_path": "Smooth paths",
  "chat.tool.draw_as_lines": "Draw as lines",
  "chat.tool.remove_background": "Remove a background",
  "chat.tool.cut_out_object": "Cut out an object",
  "chat.tool.read_text": "Read the text",
  "chat.tool.make_depth_map": "Make a depth map",
  "chat.tool.round_corners": "Round corners",
  "chat.tool.make_exact": "Make circles and straight edges exact",
  "chat.tool.break_apart": "Break apart",
  "chat.tool.fill_holes": "Fill holes",
  "chat.tool.remove_subpaths": "Remove parts of paths",
  "chat.tool.combine_shapes": "Combine shapes",
  "chat.tool.add_contour": "Add a contour",
  "chat.tool.trace_picture": "Trace a picture",
  "chat.tool.make_layered_picture": "Make a layered picture",
  "chat.tool.make_inlay": "Make an inlay",
  "chat.tool.split_part": "Split a part into pieces",
  "chat.tool.vectorize_picture": "Vectorize a picture for the laser",
  "chat.tool.capture_bed": "Photograph the bed of the X1",
  "chat.tool.capture_detail_photo": "Take a detail photo with the close camera",
  "chat.tool.measure_height": "Measure the height with the red dot",
  "chat.tool.fetch_c1_scan": "Fetch the scan of the C1",
  "chat.tool.fetch_o1_scan": "Fetch the scan of the O1's board",
  "chat.tool.list_print_passes": "List the prints on the O1",
  "chat.tool.add_print_pass": "Add a print on the O1",
  "chat.tool.update_print_pass": "Change a print on the O1",
  "chat.tool.set_pass_mask": "Set where a print prints",
  "chat.tool.align_print_to_scan": "Align to the print",
  "chat.tool.preview_print_passes": "Show the prints on the material",
  "chat.tool.list_parts": "List the parts",
  "chat.tool.place_parts": "Place parts in 3D",
  "chat.tool.label_parts": "Score the part letters",
  "chat.tool.build_in_solidcraft": "Build in SolidCraft",
  "chat.tool.set_joints": "Set the joints in 3D",
  "chat.tool.show_3d": "Show in 3D",
  "chat.tool.render_3d": "Render 3D pictures",
  "chat.tool.render_product": "Render product pictures",
  "chat.productProgress": "frame {done} of {of}",
  "chat.tool.offer_3d_view": "Offer the 3D model to turn",
  "chat.tool.read_from_solidcraft": "Read back from SolidCraft",
  "chat.tool.read_bed": "Read the bed",
  "chat.tool.set_material_zone": "Set where the material lies",
  "chat.tool.cut_scan": "Cut around the print on a scan or photo",
  "chat.tool.trace_blank": "Trace the blank",
  "chat.tool.place_on_blanks": "Place the design on the blanks",
  "chat.tool.print_onto_cut_parts": "Print onto the cut parts",
  "chat.tool.make_jig": "Make a jig",
  "chat.tool.fill_jig": "Print into the jig",
  "chat.tool.add_alignment_marks": "Add alignment marks for the O1",
  "chat.tool.align_to_marks": "Align the cut to the marks on the print",
  "chat.tool.set_bed_photo": "Show, hide, keep or remove the photo or scan",
  "chat.tool.add_test_cross": "Add the test cross",
  "chat.tool.align_camera": "Align the camera with the laser",
  "chat.tool.live_view": "Show the live video of the X1",
  "chat.tool.crop_picture": "Crop a picture",
  "chat.tool.put_picture_on_part": "Put a picture on a part",
  "chat.tool.sticker_from_picture": "Make a sticker of a picture",
  "chat.tool.engrave_picture": "Prepare a picture for engraving",
  "chat.tool.compare_engraving": "Compare the raster methods",
  "chat.tool.outline_stroke": "Outline a stroke",
  "chat.tool.list_fonts": "List the fonts",
  "chat.tool.add_text": "Add a text",
  "chat.tool.set_parameter": "Set a parameter",
  "chat.tool.add_finger_box": "Make a box with finger joints",
  "chat.tool.update_box": "Change the box",
  "chat.tool.add_mechanism": "Make a hinge, latch or lock",
  "chat.tool.update_mechanism": "Change the hinge, latch or lock",
  "chat.tool.add_living_hinge": "Cut a living hinge for a bend",
  "chat.tool.stretch_path": "Stretch a path",
  "chat.tool.scale_keeping_slots": "Scale keeping the slots",
  "chat.tool.assemble_parts": "Assemble the parts in 3D",
  "chat.tool.add_folding": "Add a folding box, card or envelope",
  "chat.tool.update_folding": "Change a folding box, card or envelope",
  "chat.tool.replace_picture": "Replace a picture",
  "chat.tool.add_picture": "Place a picture",
  "chat.tool.import_svg": "Place SVG files",
  "chat.tool.read_svg": "Read an SVG file",
  "chat.tool.make_assembly_guide": "Make an assembly guide",
  "chat.tool.edit_assembly_guide": "Edit an assembly guide",
  "chat.guideSteps": "Step by Step",
  "chat.guideEdit": "Edit",
  "chat.download": "Download",
  "chat.downloaded": "Saved",
  "chat.downloadGone": "No longer there",
  "chat.pictureFile": "Picture",
  "chat.openFile": "Open",
  "chat.guideFile": "PDF · {size}",
  "chat.made": "{day}/{month}/{year}, {hours}:{minutes}",
  "chat.sizeKb": "{n} KB",
  "chat.sizeMb": "{whole}.{tenth} MB",
  // The language of the page itself, as HTML names it.
  "guide.lang": "en",
  "guide.kind": "Assembly guide",
  "guide.need": "What you need",
  "guide.tools": "Tools and material",
  "guide.parts": "Parts",
  "guide.lettered":
    "Each part has its letter scored on it, on a face that won't show once the piece is put together.",
  "guide.steps": "Steps",
  "guide.step": "Step {n}",
  "guide.time": "Time",
  "guide.level": "Difficulty",
  "guide.easy": "easy",
  "guide.medium": "medium",
  "guide.hard": "demanding",
  "guide.tip": "Tip",
  "guide.warning": "Caution",
  "guide.hold": "Hold",
  "guide.holdOne":
    "Part {part} holds only once part {by} is on: hold it until then.",
  "guide.holdMany":
    "The {count} parts {parts} hold only once part {by} is on: hold them until then.",
  "guide.plates": "Where the parts lie",
  "guide.platesHint":
    "Find each part by its letter on the plates, as the laser cuts them.",
  "guide.plate": "Plate {n}",
  "guide.onPlates": "Plates {plates}",
  "guide.stepsFromTo": "Steps {from} to {to}",
  "guide.turnJig":
    "Laser plate {front}, the front: it engraves the front and cuts the blank out of the sheet last. Leave the sheet where it lies, take the blank out, turn it over {how} and lay it back into its hole. Then laser plate {back}, the back, which engraves it and cuts the parts out.",
  "guide.turnFrame":
    "Laser plate {front}, the front: it engraves the front and scores four corners round the blank onto what it lies on. Take the blank out, turn it over {how} and lay it back into the corners. Then laser plate {back}, the back, which engraves it and cuts the parts out.",
  "guide.turnSideways": "sideways, left to right",
  "guide.turnUpsideDown": "upside down, top to bottom",
  "guide.turnTip":
    "Tape the sheet or the blank down at its edges, so that nothing moves between the two jobs, and don't change the focus.",
  "guide.done": "Done",
  "guide.made": "Made with Promptline",
  "guide.progress": "Step {n} of {count}",
  "guide.ticks": "{count} of {all} done",
  "guide.picture": "Picture {number} of {count}",
  "guide.back": "Back",
  "guide.next": "Next",
  "guide.finish": "Finish",
  "guide.ticked": "Done",
  "guide.gone":
    "This guide is gone, as after Promptline started again: ask the chat to make it anew.",
  "guide.editTitle": "Edit the Guide",
  "guide.editHint":
    "Save makes a new version of the PDF with today's date; the older one stays under it.",
  "guide.title": "Title",
  "guide.cover": "Cover picture",
  "guide.coverDesign": "The parts on their plates",
  "guide.coverPiece": "The finished piece in 3D",
  "guide.changeCover": "Change the cover picture",
  "guide.stepText": "What to do in step {n}",
  "guide.tipHint": "Tip (optional)",
  "guide.warningHint": "Caution (optional)",
  "guide.addPicture": "Add a picture of the chat",
  "guide.swapPicture": "Swap picture {number} of step {n}",
  "guide.removePicture": "Remove picture {number} of step {n}",
  "guide.addStep": "Add a Step",
  "guide.deleteStep": "Delete step {n}",
  "guide.moveStep": "Drag to move step {n}, or use the arrow keys",
  "guide.choosePicture": "Choose a picture of the chat",
  "guide.noPictures":
    "The chat has no pictures yet: ask it for a 3D view or a picture, or send a photo.",
  "guide.save": "Save",
  "guide.leave": "Discard the changes to the guide?",
  "guide.leaveDetail":
    "What you changed since you opened it is in no PDF yet. Save makes a new version of it.",
  "guide.leaveAct": "Discard Changes",
  "guide.cancel": "Cancel",
  "guide.saving": "Saving…",
  "guide.refusedTitle": "The guide needs a title.",
  "guide.refusedText": "Step {steps} has no words: write what to do.",
  "guide.refusedBare":
    "Step {steps} has no picture. Every step needs at least one picture of its own.",
  "guide.refusedBorrowed":
    "Step {steps} shows only pictures that other steps show too. Give it a picture of its own.",
  "guide.refusedLetters":
    "The steps name parts that the guide hasn't: {letters}.",
  "guide.refusedGone":
    "The files of this guide or of a picture are gone, as after Promptline started again.",
  "guide.refusedFailed": "The guide couldn't be saved.",
  "guide.outdated":
    "The design changed since this guide was made (parts {parts}): its sizes, its plates and its pictures show the parts as they were. Update to the Design shows them as they are now; your words stay.",
  "guide.update": "Update to the Design",
  "guide.updateHint":
    "Draws the 3D pictures, the list of parts and the map of the plates as the design is now, in a new version. Your words, tips and photos stay.",
  "guide.updating": "Drawing…",
  "guide.updated": "The guide shows the design of now, as a new version.",
  "guide.updatedGone":
    "Step {list} puts on parts that are gone: delete it, or change its words and its picture.",
  "guide.updatedKept":
    "Step {list} keeps its picture of before, which only the chat can draw anew.",
  "guide.updatedAdded":
    "New in the design, without a step yet: {list}. Ask the chat to make the guide anew with it.",
  "guide.refusedModel":
    "The pictures couldn't be drawn, mostly as parts of the design have no place in 3D yet. Ask the chat to place them, then update again.",
  "chat.tool.import_xs": "Import an xTool Studio project",
  "chat.tool.web_search": "Search the web",
  "chat.web.search": "Searching the web: {query}",
  "chat.tool.read_web_page": "Read a page of the web",
  "chat.web.read": "Reading {site}",
  "chat.tool.read_atomm": "Read a project of Atomm",
  "chat.tool.import_atomm": "Import a project of Atomm",
  "chat.tool.import_pdf": "Place a PDF",
  "chat.turnSteps": "Steps of the agent: {count}",
  "chat.steps": "{count} {count:step|steps}",
  // What a task of the chat cost, and what is left of the limits of the plan.
  "usage.decimal": "{whole}.{tenth}",
  "usage.seconds": "{s} s",
  "usage.minutes": "{m} min {s} s",
  "usage.hours": "{h} h {m} min",
  "usage.thousand": "{n}k",
  "usage.million": "{n}M",
  "usage.tokens": "{n} tokens",
  "usage.cached": "{tokens}, {share} from the cache",
  "usage.percent": "{n} %",
  "usage.underOne": "< 1 %",
  "usage.fiveHours": "{share} of the 5-hour limit",
  "usage.week": "{share} of the weekly limit",
  "usage.usd": "≈ {whole}.{cents} USD",
  "usage.costHint":
    "What the task cost: how long it took, its tokens, and how much of the limits of your plan was used meanwhile, by your other chats with the agent too",
  "usage.leftFiveHours": "5 h: {share} left",
  "usage.leftWeek": "Week: {share} left",
  "usage.until": "{left} until {time}",
  "usage.time": "{hours}:{minutes}",
  "usage.date": "{day}/{month}",
  "usage.hintClaude":
    "What is left of the limits of your Claude plan, as Claude Code told it at {time}",
  "usage.hintCodex":
    "What is left of the limits of your ChatGPT plan, as Codex wrote it at {time}",
  // When a limit of the plan runs short or stops the agent, and how the task goes on.
  "limit.window.300": "5-hour limit",
  "limit.window.10080": "weekly limit",
  "limit.low":
    "Only {share} of the {window} of {agent} is left, until {time}: Promptline asked it to keep a checkpoint and note what is still left.",
  "limit.lowOpen":
    "Only {share} of the {window} of {agent} is left: Promptline asked it to keep a checkpoint and note what is still left.",
  "limit.stopped": "{agent} stopped at a limit of your plan.",
  "limit.resumes": "It goes on by itself at {time}",
  "limit.in": "in {left}",
  "limit.now": "now",
  "limit.resets": "The limit starts anew at {time}.",
  "limit.cancel": "Don't go on by itself",
  "limit.switch": "Continue with {agent}",
  "limit.goOn": "Go on with the task.",
  "progress.left": "Still to do",
  "progress.done": "Done: {items}",
  "chat.keep": "Keep",
  "chat.before": "Before",
  "chat.beforeHint": "Hold to see the drawing as it was before this answer",
  "chat.discard": "Undo them",
  "chat.undoAnswer": "Undo This Answer's Changes",
  "chat.answerUndone": "Changes taken back",
  "chat.redoAnswer": "Bring Them Back",
  "chat.undoLaterTitle": "Undo the later changes too?",
  "chat.undoLater":
    "Steps after this answer: {count}. They go back with it, in one step; Bring Them Back brings everything back.",
  "chat.undoLaterButton": "Undo All",
  "chat.retry": "Send again",
  "chat.stalled": "No answer for {seconds} s.",
  "chat.stallRetry": "Try again",
  "chat.stallStop": "Stop",
  "chat.pictureJob": "Pictures in the making: {count}",
  "chat.solidcraft.build": "SolidCraft starts the build",
  "chat.solidcraft.view": "SolidCraft takes the view",
  "chat.solidcraft.parts": "SolidCraft builds: {done} of {total} parts",
  "chat.solidcraft.check":
    "SolidCraft checks the model: {total} {total:part|parts} built",
  "chat.solidcraft.joints":
    "SolidCraft moves the joints: {total} {total:part|parts} built",
  "chat.solidcraft.picture": "SolidCraft takes the picture of the model",
  "chat.pictureJobFailed": "No pictures: {why}",
  "picture.why.limit":
    "The limit of your ChatGPT plan is reached: it goes on once the limit starts anew.",
  "picture.why.noKey":
    "{provider} has no key yet: save one in the settings, under Pictures.",
  "picture.why.signIn":
    "You aren't signed in to OpenRouter: sign in in the settings, under Pictures.",
  "picture.why.key":
    "{provider} doesn't take the key: check it in the settings, under Pictures.",
  "picture.why.keyLimit":
    "The key has reached its limit at {provider}: raise the limit there, or sign in again in the settings.",
  "picture.why.credit": "The credit at {provider} is used up: add some there.",
  "picture.why.busy":
    "{provider} takes no more requests for now: wait a little and try again.",
  "picture.why.rules": "{provider} refused the picture by its rules.",
  "picture.why.offline":
    "{provider} can't be reached: check the connection to the internet.",
  "picture.why.none":
    "{provider} sent no picture: try again, or describe it in other words.",
  "picture.why.broke": "The answer of {provider} broke off: try again.",
  "picture.why.model":
    "The model at {provider} made no picture, which costs nothing: try again, or choose another picture model under the chat.",
  "picture.why.noCodex":
    "The Codex app isn't installed: install it from OpenAI and sign in with ChatGPT, or choose another picture model under the chat.",
  "picture.why.notSaved": "The picture came, but couldn't be saved: {why}",
  "chat.picturesMissing": "{count} {count:picture|pictures} didn't come: {why}",
  "chat.pictureJobReady": "Pictures in the making: {ready} of {count} there",
  "chat.pictureJobCancel": "Cancel",
  "chat.pictureJobCancelled": "Pictures cancelled.",
  "chat.pictureJobCancelledKept":
    "Pictures cancelled; the {count} that came stay.",
  "chat.pictureStyle": "Picture style for the laser",
  "chat.pictureStyleNone": "Any style",
  "chat.pictureClear": "Without background",
  "chat.pictureClearHint":
    "New pictures come as a motif alone with a clear background, for stickers and engravings",
  "style.line": "Line drawing",
  "style.woodcut": "Woodcut",
  "style.stipple": "Stipple",
  "style.grey": "High-contrast grey",
  "style.relief": "Relief",
  "style.photo": "Photo for engraving",
  "chat.styleReference": "Style of the project",
  "chat.styleReferenceHint":
    "New pictures take the style of this picture, so that all sides look alike",
  "chat.styleReferenceUse": "Use for new pictures",
  "chat.styleReferenceRemove": "Remove",
  "chat.styleReferenceSet": "As style of the project",
  "chat.styleReferenceNone":
    "No style yet: the first picture you choose becomes it.",
  "chat.regionEdit": "Change only this",
  "chat.pictureRefused":
    "The picture model refused this by its own rules, as it often does for characters of games and films, logos and real people; Promptline can't switch that off. A picture of the motif that you send yourself, Promptline traces into lines with Vectorize for the Laser, without a picture model.",
  "chat.lines": "Enter sends, Shift+Enter starts a new line",
  "layers.kerf": "Kerf",
  "layers.kerfOf": "The kerf of {name} in mm",
  "layers.kerfHint":
    "The width in mm that a cut burns away; each file for the machine moves the outline of a part half of it outwards and each hole half of it inwards. Empty for none.",
  "layers.cutModeOf": "How the C1 cuts {name}",
  "layers.cutModeHint":
    "How deep the knife of the C1 cuts this layer: a kiss cut through the sticker only, its backing left whole; a die cut through both; or as the material in xTool Studio says.",
  "layers.cutMode.material": "Material",
  "layers.cutMode.kiss": "Kiss cut",
  "layers.cutMode.through": "Die cut",
  "chat.working": "Working",
  "chat.toolDone": "Done",
  "chat.toolFailed": "Failed",
  "chat.link.ask": "Open {site} in your browser?",
  "chat.link.open": "Open",
  "nest.look.searching": "Finding the largest size",
  "nest.look.fits": "{size} mm fits",
  "nest.look.misses": "{size} mm doesn't fit",
  "nest.look.placing": "Nesting at {size} mm",
  "nest.look.nesting": "Nesting",
  "nest.look.try": "Try {tries}",
  "nest.look.ways": "{tries} of {of} ways",
  "nest.look.rest": "best rest {rest} %",
  "nest.look.plate": "Plate {plate}",
  "nest.look.stop": "Stop nesting (Esc)",
  "nest.look.fitting": "Counting how many more fit",
  "nest.look.count": "{count}×",
  "menu.depthMap": "Make Depth Map",
  "depth.name": "Depth map of {name}",
  "depth.remakePictureModel": "Remake with Picture Model",
  "depth.remakeLocal": "Remake on This Computer",
  "depth.look.download": "Loading the depth model…",
  "depth.look.megabytes": "{received} of {total} MB",
  "upscale.look.download":
    "Downloading the model that makes pictures sharp, once",
  "upscale.look.running": "Making the picture larger and sharp",
  "upscale.look.tiles": "{done} of {total} parts",
  "upscale.look.done": "Made {factor}× larger and sharp",
  "upscale.look.local":
    "Made {factor}× larger without the model, which didn't load",
  "sharpness.coarse":
    "Too coarse for its size: {dpi} dpi, the laser needs about {needed} dpi.",
  "sharpness.coarsePrint":
    "Too coarse to print sharp: {dpi} dpi, the print needs about {needed} dpi.",
  "ppi.look.running": "Bringing {name} to 500 PPI",
  "ppi.look.done": "{name} has 500 PPI, made sharp by the model",
  "ppi.look.local": "{name} has 500 PPI",
  "ppi.kept": "{ppi} PPI, kept at 500 when its size changes",
  "ppi.making": "{ppi} PPI, being brought to 500",
  "ppi.capped": "{ppi} PPI, as many as a picture this large can keep",
  "ppi.own": "{ppi} PPI",
  "ppi.bring": "Bring to 500 PPI",
  "hint.ppi":
    "Makes the picture sharp at 500 pixels per inch of its size, from the picture as it is now, and keeps it so when its size changes",
  "model3d.look.download": "Loading TripoSR for 3D models, once",
  "model3d.look.downloadIsnet":
    "Loading ISNet, which cuts subjects out of photos, once",
  "model3d.look.starting": "Making the 3D model…",
  "model3d.look.loading": "Starting TripoSR…",
  "model3d.look.cutting": "ISNet cuts the subject out of the photo…",
  "model3d.look.seeing": "TripoSR looks at the picture…",
  "model3d.look.shaping": "Shaping the surface of the 3D model…",
  "model3d.look.gpu": "on the graphics card",
  "model3d.look.cpu": "on the processor, which takes a few minutes",
  "model3d.look.online": "fal.ai makes the 3D model…",
  "model3d.look.done": "3D model made",
  "model3d.look.doneOnline": "3D model made by fal.ai",
  // Why a model made nothing of a picture, in the bar above the canvas.
  "look.why.liner": "The model of line drawings",
  "look.why.unsaid": "it didn't say why",
  "look.why.offline":
    "{model} didn't load from {host} ({why}): check the connection to the internet.",
  "look.why.damaged": "{model} came damaged: try again later.",
  "look.why.noModel": "The model didn't load: {why}",
  "look.why.stopped": "{model} stopped: {why}",
  "look.why.late": "It took too long: try again later.",
  "look.why.subject":
    "The subject doesn't stand alone in the picture, and ISNet, which cuts it out, didn't load: take a picture with a clear background.",
  "look.why.cutting":
    "The subject has to be cut out first, and ISNet didn't load: {why}",
  "look.why.nothingCut":
    "ISNet found no subject that stands out from what is round it.",
  "look.why.nothingSeen":
    "TripoSR found no body in the picture: take one of a whole object, seen from a little above.",
  "look.why.nothingAtPoint":
    "SAM found no object there: right-click the middle of the object.",
  "look.why.nothingLeft":
    "The object that SAM found couldn't be cut out of the picture.",
  "look.why.notPlaced": "The line drawing couldn't be made a picture.",
  "look.why.unread": "Tesseract couldn't read the picture: {why}",
  "look.why.falOffline":
    "fal.ai can't be reached ({why}): check the connection to the internet.",
  "look.why.falKey": "fal.ai doesn't take the key: check it in the settings.",
  "look.why.falNoKey":
    "fal.ai needs a key of your own: save it in the settings.",
  "look.why.falCredit": "The account of the key at fal.ai has no credit.",
  "look.why.falStatus": "fal.ai answered with HTTP {why}",
  "look.why.falNone": "fal.ai made no model: {why}",
  "look.why.falDownload": "The model didn't load from fal.ai: {why}",
  "look.why.falWrong":
    "fal.ai gave an answer that Promptline can't use: try again later.",
  "model3d.look.failed": "No 3D model",
  "cutout.look.cutting": "ISNet cuts the subject out…",
  "cutout.look.cpu": "on the processor",
  "cutout.look.done": "Subject cut out by ISNet",
  "cutout.look.failed": "No subject cut out",
  "lines.look.download": "Loading the model of line drawings, once",
  "lines.look.drawing": "Drawing the picture as lines…",
  "lines.look.done": "Picture drawn as lines",
  "lines.look.failed": "No line drawing",
  "segment.look.download": "Loading SAM, which cuts out objects, once",
  "segment.look.cutting": "SAM cuts the object out…",
  "segment.look.done": "Object cut out by SAM",
  "segment.look.failed": "No object cut out",
  "menu.cutOutObject": "Cut Out the Object Here",
  "text.look.download": "Loading the language data of Tesseract, once",
  "text.look.reading": "Tesseract reads the text…",
  "text.look.done": "Text read by Tesseract",
  "text.look.none": "No text found",
  "text.look.lines": "Lines: {count}",
  "text.look.failed": "No text read",
  "menu.readText": "Recognize Text",
  "words.readText": "OCR, read text, letters",
  "chat.localText":
    "Text of {name}, read here on the computer, without the agent and its quota:\n\n{text}",
  "chat.localNoText":
    "Tesseract found no text in {name}, here on the computer. For anything more, write what you want.",
  "chat.localDone":
    "{what}, here on the computer, without the agent and its quota. For anything more, write what you want.",
  "chat.localVector":
    "{name} is a vector drawing now, made here on the computer, without the agent and its quota.",
  "chat.localSize": "{width} × {height} mm.",
  "chat.localRing":
    "Circles and straight edges are exact: the ring is {diameter} mm across and {ring} mm wide. Everything free between them keeps its own curves.",
  "chat.localExact":
    "Circles and straight edges are exact. Everything free between them keeps its own curves.",
  "chat.localManyShapes":
    "That is a lot for the laser, as of a photo: undo it and write “draw it as lines” first, or engrave the picture as it is.",
  "chat.localOpened":
    "Open in xTool Studio, in the tab “{tab}”, without the agent and its quota.",
  "chat.localNotOpened": "Nothing was opened in xTool Studio.",
  "chat.localNameStarts":
    "The picture model draws the name “{name}” in your design, {count} {count:time|times}, without the chat's agent. The best picture takes its place on its own; the others stay in the slideshow below.",
  "chat.nameDone":
    "The name “{name}” is in the design, the rest as it was. Please read it once letter by letter before you cut.",
  "chat.namePieces":
    "The design now falls into {count} pieces: a part of the name has no hold. Take another picture of the slideshow or ask for new ones.",
  "chat.nameNowhere":
    "None of these pictures could be laid into the design, which stays as it was.",
  "chat.localMarks":
    "The plate got three alignment marks for the laser or the cutter that comes after the print.",
  "chat.localBeforeStart":
    "Before you start the machine: the check finds {count} {count:error|errors}, on {objects}. The panel Check shows where.",
  "chat.localMirrored":
    "Mirrored side to side about the common middle, without the agent and its quota: {names}.",
  "chat.localAndMore": "{names} and {count} more",
  "chat.localMirrorLeft":
    "{count} {count:object|objects} of the plate stayed as {count:it is|they are}: what is locked, marks and what stands for something real, such as a clamp.",
  "local.remove_background": "Background of {name} removed",
  "local.draw_as_lines": "{name} drawn as lines",
  "local.make_depth_map": "Depth map of {name} made",
  "local.add_3d_model": "3D model of {name} made",
  "local.read_text": "Text of {name} read",
  "depth.look.estimating": "Computing the depth map…",
  "depth.look.drawing": "The picture model draws the depth map…",
  "depth.look.done": "Depth map made",
  "depth.look.drawn": "Depth map drawn by the picture model",
  "depth.look.failed": "No depth map",
  "depth.look.close": "Close",
  "depth.failed.offline":
    "The depth model didn't download: check the connection to the internet.",
  "depth.failed.mismatch":
    "The downloaded depth model is damaged: try again later.",
  "depth.failed.picture-off":
    "The picture model is off: choose one under the chat, or make the map on this computer.",
  "depth.failed.picture": "The picture model made none: {why}",
  "depth.failed.gone": "The picture is gone.",
  "depth.failed.window": "The picture couldn't be read.",
  "depth.failed.broke": "It broke off: {why}",
  "hint.depthMap":
    "Make a depth map of the picture in greys for relief engraving, near white and far black, here on the computer",
  "hint.depthPictureModel":
    "Have the picture model draw the depth map again, in its place",
  "hint.depthLocal":
    "Estimate the depth map again here on the computer, in its place",
  "nest.look.series": "Series of names",
  "nest.look.names": "{made} of {of} names",
  "combine.look.title": "Combining shapes",
  "combine.look.pairs": "{done} of {of} pairs",
  "smooth.look.title": "Smoothing paths",
  "smooth.look.paths": "{count} {count:path|paths}",
  "mosaic.look.title": "Detail photo",
  "mosaic.look.photos": "{done} of {of} photos",
  "mosaic.look.joining": "Joining the {of} photos",
  "mosaic.look.stop": "Cancel the detail photo (Esc)",
  "fits.counting": "Counting how many more fit…",
  "fits.count": "{count}× more fit",
  "fits.capped": "{count}× or more fit",
  "fits.none": "No more fit",
  "fits.place": "Place",
  "fits.hint":
    "Copies of the selection, as many as fit onto the free material beside what lies there, with the gap of the nesting: the material that the camera found, or else the artboard",
  "chat.thinking": "Claude Code is working…",
  "chat.thinkingNow": "Thinking",
  "chat.thought": "Thought",
  "chat.stopped": "The agent stopped before it was done.",
  // What a screen reader says of what came into the chat (chat-said.ts).
  "chat.saidDone": "The agent is done.",
  "chat.saidPictures": "{count} {count:picture|pictures} in the chat.",
  "chat.saidFile": "The file {name} is in the chat.",
  "chat.notStarted": "{agent} didn't start: {reason}.",
  "chat.ended": "{agent} ended with {code}.",
  "chat.noServer":
    "The chat can't reach the drawing, since the MCP server of Promptline didn't start: {reason}",
  "chat.brokeOff": "This message broke off: {why}",
  "chat.endedWith": "{agent} ended with {code}: {detail}.",
  "chat.need.claude.missing":
    "The chat needs Claude Code, which isn't on this computer or wasn't found. The setup installs it.",
  "chat.need.claude.signed-out":
    "Claude Code isn't signed in. Sign in once with your plan of Claude, then send the message again.",
  "chat.need.claude.outdated":
    "This Claude Code is too old for the chat. Update it, then send the message again.",
  "chat.need.codex.missing":
    "ChatGPT in the chat needs Codex, which isn't on this computer or wasn't found.",
  "chat.need.codex.signed-out":
    "Codex isn't signed in. Sign in once with your ChatGPT, then send the message again.",
  "chat.need.codex.outdated":
    "This Codex is too old for the chat. Update it with codex update in a terminal, or its app, then send the message again.",
  "chat.openSetup": "Set Up the Chat…",
  "chat.sessionAnew":
    "{agent} no longer has its own notes of this chat, which it keeps for about a month on one computer. It reads the messages again and goes on.",
  "chat.serviceRetry":
    "The service of {agent} doesn't answer. New try {attempt} of {most}…",
  "chat.serviceWait":
    "{agent} doesn't reach its service. It goes on once the network is back…",
  "chat.compacting":
    "The chat got long: {agent} sums it up to go on, which takes a moment…",
  "chat.fileGone":
    "{files}: moved, deleted or changed since you added it. Your message waits in the field: send it without the file, or add it again.",
  "chat.attach": "Attach files",
  "chat.removeFile": "Remove {name}",
  "chat.tooManyFiles": "At most {count} files go with a message.",
  "chat.filesTooLarge":
    "The files of a message have at most {size} MB together.",
  "chat.leftOutKind":
    "Only pictures, PDFs, text, 3D models and projects of xTool Studio go with a message, such as PNG, JPEG, PDF, AI, SVG, DXF, TXT, STL or XS.",
  "chat.leftOutLarge": "A file has at most {size} MB.",
  "chat.leftOut": "Left out: {names}.",
  "chat.andMore": "{names} and {count} more",
  "chat.noFile": "A file came without its name or its content.",
  "chat.fileKind":
    "{name} can't go with a message: only pictures, PDFs and text, such as PNG, JPEG, PDF, SVG, DXF or TXT.",
  "chat.fileTooLarge": "{name} is larger than {size} MB.",
  "chat.tool.get_document": "Read the document",
  "chat.tool.get_feature_tree": "Read the feature tree",
  "chat.tool.render_preview": "Look at the canvas",
  "chat.tool.follow_side": "Keep an object on a side",
  "chat.tool.add_shape": "Add a shape",
  "chat.tool.update_object": "Change an object",
  "chat.tool.transform_objects": "Scale, mirror or turn",
  "chat.tool.remove_objects": "Remove objects",
  "chat.tool.add_layer": "Add a layer",
  "chat.tool.update_layer": "Change a layer",
  "chat.tool.set_artboard": "Set the artboard",
  "chat.tool.set_cup": "Lay the artboard round a cup",
  "chat.tool.set_crystal": "Set the block of crystal",
  "chat.tool.place_in_crystal": "Place in the crystal",
  "chat.tool.add_3d_model": "Put a 3D model into the crystal",
  "chat.tool.turn_3d_model": "Turn the 3D model",
  "chat.tool.render_crystal": "Look at the crystal",
  "chat.tool.export_crystal": "Export the crystal for xTool Studio",
  "chat.tool.show_crystal": "Show the crystal in 3D",
  "chat.tool.list_machines": "List the machines",
  "chat.tool.read_history": "Read the history",
  "chat.tool.undo": "Undo",
  "chat.tool.redo": "Redo",
  "chat.tool.checkpoint": "Keep a checkpoint",
  "chat.tool.restore_checkpoint": "Go back to a checkpoint",
  "chat.tool.list_checkpoints": "List the checkpoints",
  "chat.tool.note_progress": "Note where the task stands",
  "chat.tool.update_shape": "Change the numbers of a shape",
  "chat.tool.get_view": "Read the view",
  "chat.tool.set_view": "Change the view",
  "chat.tool.select_objects": "Select objects",
  "chat.tool.duplicate_objects": "Duplicate objects",
  "chat.tool.stack_objects": "Arrange objects",
  "chat.tool.save_project": "Save the project",
  "chat.tool.save_machine": "Keep a machine of your own",
  "chat.tool.place_on_material": "Place on the material",
  "chat.tool.export_file": "Export a file",
  "chat.tool.run_tools": "Several steps at once",
  "chat.batch": "Several steps at once: {label}",
  "layers.objects": "{count} {count:object|objects}",
  "layers.show": "Show {name}",
  "layers.hide": "Hide {name}",
  "layers.lock": "Lock {name}",
  "layers.unlock": "Unlock {name}",
  "layers.rename": "Double-click to rename",
  "layers.process": "The process of {name}",
  "layers.delete": "Delete {name} with its objects",
  "layers.material": "Material…",
  "layers.laserHint":
    "What the laser does on this layer, which goes to xTool Studio: on the X1 the values that xTool Studio shows for its module",
  "layers.power": "Power",
  "layers.speed": "Speed",
  "layers.passes": "Passes",
  "layers.lines": "Lines",
  "layers.dpi": "Resolution",
  "layers.dot": "Dot time",
  "layers.powerOf": "Power of {name}",
  "layers.speedOf": "Speed of {name}",
  "layers.passesOf": "Passes of {name}",
  "layers.linesOf": "Lines per cm of {name}",
  "layers.dpiOf": "Dots per inch of {name}",
  "layers.dotOf": "How long the laser rests on each dot of {name}",
  "layers.beamOf": "Beam of {name}",
  "layers.beamHint":
    "How the X1 guides the beam: swinging for small patterns, straight down for large areas",
  "layers.beam.swing": "Swinging",
  "layers.beam.vertical": "Straight down",
  "refused.laser":
    "Power 1 to 100 %, speed 0.1 to 1000 mm/s, 1 to 50 passes, 1 to 800 lines per cm, 1 to 1270 DPI, 40 to 3000 µs per dot.",
  "refused.kerf": "A kerf is 0 to {most} mm wide.",
  "refused.c1": "The C1 doesn't take that value.",
  "refused.material": "The material doesn't fit",
  "layers.add": "New layer",
  "layers.new": "Layer {number}",
  "layers.copyOf": "{name} copy",
  "layers.selectObjects": "Select Its Objects",
  "layers.duplicate": "Duplicate Layer",
  "layers.mergeDown": "Merge Down",
  "layers.renameIt": "Rename Layer…",
  "layers.up": "Move Layer Up",
  "layers.down": "Move Layer Down",
  "inspector.lengths": "Length of the paths",
  "inspector.time": "Time of the job",
  "inspector.sticker": "Sticker",
  "inspector.stickerHint":
    "Prints the selection and cuts its contour at the distance, one round a group, for the C1 or a printer with registration marks",
  "sticker.layer": "Cut",
  "scanCut.title": "Scan cut",
  "photoCut.title": "Photo cut",
  "scanCut.line": "line",
  "bed.holderName": "Holder",
  "bed.outlineName": "Outline of piece",
  "inspector.weeding": "Weeding…",
  "inspector.weedingHint":
    "A frame around the selection and lines between its parts, on the layer that cuts it, so that the vinyl around it peels off in pieces",
  "weeding.title": "Weeding",
  "weeding.margin": "Margin",
  "weeding.lines": "Lines",
  "weeding.across": "Across",
  "weeding.down": "Down",
  "weeding.both": "Both",
  "weeding.hint":
    "The lines run between the parts from the frame to the frame and stop the margin before each part.",
  "weeding.make": "Add",
  "weeding.refused":
    "The margin takes a number of mm above 0 and at most {most}.",
  "weeding.groupName": "Weeding",
  "weeding.frameName": "Weeding frame",
  "weeding.linesName": "Weeding lines",
  "inspector.stickerSheet": "Sticker sheet…",
  "inspector.stickerSheetHint":
    "Fills a sheet with copies of the selected sticker, as many as fit",
  "inspector.peelTabs": "Add peel tabs",
  "inspector.peelTabsHint":
    "Gives the selected shapes a small tab to peel them by, with a kiss cut across its base",
  "stickerSheet.title": "Sticker sheet",
  "stickerSheet.size": "Sheet",
  "stickerSheet.size.a4": "A4 (210 × 297 mm)",
  "stickerSheet.size.a5": "A5 (148 × 210 mm)",
  "stickerSheet.size.c1": "C1 mat (304.8 mm)",
  "stickerSheet.size.custom": "Custom size",
  "stickerSheet.width": "Width",
  "stickerSheet.height": "Height",
  "stickerSheet.gap": "Gap",
  "stickerSheet.cut": "Cut",
  "stickerSheet.cut.through": "Through, one by one",
  "stickerSheet.cut.kiss": "Kiss cut on the sheet",
  "stickerSheet.peel": "Peel help",
  "stickerSheet.peel.none": "None",
  "stickerSheet.peel.tab": "Peel tab",
  "stickerSheet.peel.border": "Peel border",
  "stickerSheet.border": "Border",
  "stickerSheet.marks": "Registration marks",
  "stickerSheet.hint.tab":
    "Each sticker is cut out through its backing, with a small tab to peel it by and a kiss cut across the tab's base, which is cut first. Test both depths with a test cut on the C1.",
  "stickerSheet.hint.border":
    "Each sticker is kiss cut on its contour first, then cut out through its backing at the border's distance. Weeding the rim first is easiest.",
  "stickerSheet.hint.none":
    "Each sticker is cut out through its backing: a loose piece to peel when you need it.",
  "stickerSheet.hint.kiss":
    "The stickers are kiss cut on the sheet, their backing left whole; then the border of the sheet is cut through around them.",
  "stickerSheet.make": "Fill",
  "stickerSheet.refused":
    "A custom sheet is {least} to {most} mm on each side, the gap above 0 and at most {gap} mm, a peel border above 0 and at most {border} mm.",
  "stickerSheet.sticker": "Sticker",
  "stickerSheet.frame": "Sheet border",
  "peel.kissLayer": "Kiss cut",
  "peel.throughLayer": "Die cut",
  "peel.kiss": "kiss cut",
  "peel.border": "peel border",
  "peel.refused": "No peel tab fits",
  "peel.refusedDetail":
    "A tab needs a corner or an edge of the shape that lies 1 mm clear of the other cuts.",
  "menu.registration": "Registration Marks",
  "registration.layer": "Registration marks",
  "dimension.add": "Add Dimensions",
  "dimension.hint":
    "Its width above and its height to the left as dimension lines, helpers that no export takes",
  "dimension.layer": "Dimensions",
  "dimension.remove": "Remove Dimensions",
  "dimension.removeHint":
    "Takes the dimension lines of the selection away again",
  "inspector.cutOrder": "Order the Cuts",
  "inspector.cutOrderHint":
    "Cuts the holes of a part before the part, and goes from each to the nearest next",
  "box.part.bottom": "bottom",
  "box.part.lid": "lid",
  "box.part.front": "front",
  "box.part.back": "back",
  "box.part.left": "left",
  "box.part.right": "right",
  "layers.ownProcess":
    "The machine does this with the object, whatever its layer does",
  "chat.you": "You:",
  "chat.answer": "Answer:",
  "chat.options": "Chat and pictures",
  "chat.optionsHint": "Who answers in the chat, and how it makes pictures",
  "chat.optionsChat": "Chat",
  "chat.optionsPictures": "Pictures",
  "chat.optionsModel": "Model",
  "chat.optionsPace": "Pace",
  "chat.optionsStyle": "Style",
  "chat.noPictures": "No pictures",
  "inspector.machine": "Machine",
  "inspector.material": "Material",
  "inspector.chooseMaterial": "Choose…",
  "inspector.ownSize": "None: a size of your own",
  "settings.groups": "Groups of settings",
  "settings.find": "Find a setting",
  "settings.none": "No setting has these words.",
  "note.close": "Close the note",
  "note.unlock": "Unlock",
  "note.unlockLayer": "Unlock a Layer",
  "note.allLocked": "Every layer is locked, so there is nowhere to draw.",
  "note.layerLocked": "The layer {name} is locked, and all that lies on it.",
  "note.locked": "{name} is locked.",
  "refusedStep.tab":
    "Another tab came to the front before the step was done, so it wasn't made.",
  "refusedStep.gone":
    "The object is gone by now, so the drawing stays as it is.",
  "refusedStep.formula":
    "A formula or a parameter doesn't allow that value, so the drawing stays as it is.",
  "refusedStep.constraint":
    "A relation holds the shape as it is. The inspector lists it, and can take it away.",
  "refusedStep.other":
    "That doesn't work with this drawing, so it stays as it is.",
  "job.title": "What the machine does",
  "job.values": "{power} %, {speed} mm/s",
  "job.noMaterial":
    "No material is chosen, so nothing has a power and a speed: xTool Studio would start with 1 % at 20 mm/s.",
  "job.noValues":
    "No power and no speed: {layers}. Choose the material again, or type them at the layer.",
  "job.choose": "Choose a material",
  "work.laser": "Laser",
  "work.cutter": "Cutter",
  "work.printer": "Printer",
  "work.machine": "Machine",
  "work.nothing": "Nothing",
  "work.hint":
    "What the machine does with the selection, which goes onto the layer that does it",
  "work.values": "{layer}: {power} %, {speed} mm/s",
  "work.layer": "Layer {layer}",
  "work.layerHint": "Shows the layer that has the power and the speed",
  "work.noMaterial": "No power and speed yet: choose a material",
  "work.materialHint":
    "Shows the materials: the one that you choose sets the power and speed of each layer",
  "process.cut": "Cut",
  "process.score": "Score",
  "process.engrave-vector": "Engrave",
  "process.engrave-raster": "Raster",
  "process.print-and-cut": "Print & cut",
  "process.print": "Print",
  // The inspector.
  "inspector.hint": "Select an object to see its properties.",
  "inspector.objects": "{count} objects",
  "inspector.size": "{width} × {height} mm",
  "inspector.sizeOn": "{width} × {height} mm · {machine}",
  "inspector.cupNarrower":
    " · {narrow} % narrower at its narrow end, which xTool Studio's image correction evens out",
  "inspector.sizeApart": "{width} × {height} mm · {gap} mm apart",
  "inspector.sizeOverlap": "{width} × {height} mm · overlapping",
  "inspector.saveMachine": "Save as my machine",
  "inspector.removeMachine": "Remove my machine",
  "machine.ownName": "My machine {width} × {height}",
  "inspector.artboard": "Artboard",
  "inspector.artboardHint":
    "The artboard is the material, and the page of the export. The canvas around it has no end.",
  "inspector.plateHint":
    "Each plate is a job of its own, on the machine that it is made on. Plate 1 is the artboard, whose machine every plate without one of its own follows.",
  "inspector.plateLikeFirst": "Like Plate 1",
  "inspector.backOf": "the back of plate {at}",
  "inspector.twoSided": "Engrave Both Sides",
  "inspector.turnSideways": "Turn Sideways",
  "inspector.turnUpsideDown": "Turn Upside Down",
  "inspector.alignJig": "Jig",
  "inspector.alignFrame": "Frame",
  "inspector.oneSide": "One Side Only",
  "inspector.swap": "Portrait ⇄ landscape",
  "inspector.fit": "Fit to content ({margin} mm margin)",
  "field.artboardWidth": "W",
  "field.artboardHeight": "H",
  "field.machineName": "Machine",
  "field.machineFinest": "Finest detail",
  "field.machineLines": "Lines per mm",
  "kind.rect": "Rectangle",
  "kind.ellipse": "Ellipse",
  "kind.path": "Path",
  "kind.text": "Text",
  "kind.image": "Picture",
  "field.x": "X",
  "field.y": "Y",
  "field.width": "W",
  "field.height": "H",
  "field.roundDiameter": "Ø",
  "field.cornerRadius": "Corner radius",
  "field.fill": "Fill",
  "field.stroke": "Stroke",
  "field.strokeWidth": "Stroke width",
  "field.rotation": "Angle",
  "inspector.none": "None",
  "inspector.mixed": "Mixed",
  "inspector.choose": "Choose the {field}",
  "inspector.picker": "The {field}",
  "inspector.more": "More colours…",
  "refused.color": "A colour is #rrggbb or #rgb, or empty for none.",
  "refused.length":
    "A length is a number of mm, such as {example}, a sum, such as 90/2, or a number of cm or inches, such as 9 cm.",
  "refused.number": "This takes a number, such as {example}.",
  "refused.stroke": "A stroke is 0 mm wide or more.",
  "refused.corners": "Corners are 0 mm round or more.",
  "refused.size": "A size is more than 0 mm.",
  "refused.cup":
    "A cup is {low} to {high} mm across, and its handle takes {none} to {most} degrees.",
  // The context menu.
  "menu.undo": "Undo",
  "menu.redo": "Redo",
  "menu.cut": "Cut",
  "menu.copy": "Copy",
  "menu.refer": "Add to Chat as Reference",
  "menu.paste": "Paste",
  "menu.pasteInPlace": "Paste in Place",
  "menu.duplicate": "Duplicate",
  "menu.exportSelection": "Export Selection…",
  "menu.delete": "Delete",
  "menu.copyStyle": "Copy Style",
  "menu.pasteStyle": "Paste Style",
  "menu.front": "Bring to Front",
  "menu.forward": "Bring Forward",
  "menu.backward": "Send Backward",
  "menu.back": "Send to Back",
  "menu.flipHorizontal": "Flip Horizontally",
  "menu.flipVertical": "Flip Vertically",
  "check.title": "Check for the machine",
  "check.ready": "Ready",
  "check.look": "to check",
  "check.ok": "Ready for xTool Studio: nothing to fix.",
  "check.outside":
    "{count} {count:object reaches|objects reach} beyond the artboard: move {count:it|them} onto it, or make the artboard larger.",
  "check.off-material":
    "{count} {count:object lies|objects lie} beyond the material on the bed, or over a hole or a burn in it: move {count:it|them} to where the material is whole.",
  "check.open-cut":
    "{count} open {count:path|paths} to cut: what {count:it goes|they go} round stays in the sheet. Close {count:it|them}, or score {count:it|them} where {count:it is|they are} only a line.",
  "check.duplicate":
    "{count} objects lie on each other: the machine would work there twice. Keep one of each.",
  "check.tiny":
    "{count} {count:part to cut is|parts to cut are} smaller than 0.5 mm and {count:burns|burn} away: make {count:it|them} larger, or delete {count:it|them}.",
  "check.falls-through":
    "{count} {count:part|parts} to cut {count:falls|fall} through the cells of your bed of {size} mm, or {count:stands|stand} up in one, where the head runs into {count:it|them}: hold {count:it|them} with tabs, or lay a board below.",
  "check.text":
    "{count} {count:text without an outline stays|texts without an outline stay} out of the export, as {count:its|their} font isn't here: choose another font.",
  "check.no-process":
    "The layer {layer} has no process for {count} {count:object|objects}, so nothing is made of {count:it|them}: choose one in the layers.",
  "check.hidden":
    "The layer {layer} is hidden: its {count} {count:object stays|objects stay} out of the export.",
  "check.coarse":
    "{count} {count:picture|pictures} with only {size} dpi at {count:its size: it engraves or prints|their size: they engrave or print} blurred. The inspector makes {count:it|them} larger and sharp.",
  "check.wide-line":
    "{count} {count:line|lines} to engrave {count:is|are} drawn {size} mm wide or wider: the laser engraves {count:it|each} as thin as its beam. Outline stroke turns {count:it into an area|them into areas}.",
  "check.light-area":
    "{count} white or light {count:area|areas} to engrave {count:burns|burn} like any dark one: the laser goes by the layer, not by the colour.",
  "check.picture-line":
    "{count} {count:picture is|pictures are} to be cut or scored, of which the machine makes nothing: {count:it needs|they need} a layer that engraves or prints.",
  "check.off-blank":
    "{count} {count:object|objects} on a plate of two sides {count:lies|lie} off the blank: turned over, {count:it lands|they land} on the sheet round it or on what it lies on.",
  "check.too-large":
    "{count} {count:part is|parts are} larger than the working area ({machine}): split {count:it|them} into pieces that join, or make {count:it|them} smaller.",
  "check.artboard": "artboard",
  "check.beyond-machine":
    "{count} {count:object reaches|objects reach} beyond the working area of the {machine}: move {count:it|them} into it, or onto a plate of {count:its|their} own.",
  "check.not-offered":
    "{count} {count:object has|objects have} the process {process}, which the {machine} doesn't offer: choose another process.",
  "check.double-line":
    "{count} {count:object has|objects have} lines on each other, which the machine would follow twice: keep one of them, or move the parts apart.",
  "check.crossing":
    "{count} {count:object|objects} to cut {count:has|have} outlines that cross: the parts come out in pieces. Move them apart or unite them; Join does it for the letters of a text.",
  "check.too-fine":
    "{count} {count:part to cut has|parts to cut have} details or gaps narrower than {size} mm, which the laser burns away: make {count:it|them} larger, or draw the details wider.",
  "check.mark-on-cut":
    "{count} {count:text or mark runs over the edge of its part|texts or marks run over the edge of their part} or over a hole, where the cut takes a piece of {count:it away: move it onto the part, or make it smaller|them away: move them onto the part, or make them smaller}.",
  "check.thin-web":
    "{count} {count:web|webs} of material between the cuts of a part {count:is|are} narrower than {size} mm, as between a hole and the edge: {count:it breaks or burns|they break or burn} through. Move the cuts apart, or make the hole smaller.",
  "check.pin-tight":
    "{count} {count:hole or slot is smaller than the part through it|holes or slots are smaller than the part through them}, which reaches {size} mm into the material: it doesn't go in or splits the part. Make {count:it|them} larger.",
  "check.pin-loose":
    "{count} {count:hole is|holes are} only {size} % filled by the part through {count:it|them}: it turns loose or doesn't grip.",
  "check.slot-loose":
    "{count} {count:slot or gap is|slots or gaps are} {size} mm wider than the board or finger in {count:it|them}: the joint wobbles.",
  "check.mark-covered":
    "{count} {count:mark is|marks are} {size} % covered by another part once the piece is assembled: move the mark to a free place of its face, or the part.",
  "check.mark-facing-in":
    "{count} {count:mark lies on the side of its part|marks lie on the side of their part} that faces into the assembled piece, while its other side shows: turn the part over, or put the {count:mark|marks} on its back.",
  "check.mark-upside-down":
    "{count} {count:text or picture stands on its head|texts or pictures stand on their heads} on a wall of the assembled piece: turn {count:it|them} half round.",
  "check.mark-sideways":
    "{count} {count:text or picture lies on its side|texts or pictures lie on their sides} on a wall of the assembled piece: turn {count:it|them} upright.",
  "check.mark-unreadable":
    "{count} {count:text or picture|texts or pictures} on a lying face of the assembled piece {count:reads|read} from a side where the parts round {count:it hide it: turn it to read from where it shows|them hide them: turn them to read from where they show}.",
  "check.mark-across":
    "{count} {count:text or picture|texts or pictures} on a lying face of the assembled piece {count:reads|read} across the others: turn {count:it|them} to read as those do.",
  "check.reserved":
    "{count} {count:object lies|objects lie} on an area kept free, or nearer to it than {size} mm: move {count:it|them} away.",
  "check.overlap":
    "{count} {count:part lies on another|parts lie on each other}: move them apart.",
  "check.too-close":
    "{count} {count:part to cut lies|parts to cut lie} nearer than {size} mm to another one, where they burn into each other: move them apart.",
  "check.source": "In the template",
  "check.sourceHint":
    "Already like this in the file or template that was put in",
  "check.fix.duplicate": "Remove Doubles",
  "check.fix.double-line": "Remove Doubles",
  "check.fix.falls-through": "Hold with Tabs",
  "check.fix.too-large": "Split into Pieces",
  "check.fix.open-cut": "Close {count:Outline|Outlines}",
  "check.fix.slots": "Bring Slots to {size} mm",
  "check.accept": "Leave as it is",
  "check.accepted":
    "{count} {count:finding left as it is|findings left as they are}.",
  "check.restore": "Show again",
  "check.place": "Place {at} of {of}",
  "gradient.title": "Gradient",
  "gradient.none": "None",
  "gradient.solid": "Colour",
  "gradient.linear": "Linear",
  "gradient.radial": "Radial",
  "gradient.stop": "{color} at {offset} %",
  "gradient.color": "Colour of the marker",
  "gradient.remove": "Remove colour",
  "gradient.reverse": "Reverse",
  "gradient.hint":
    "A click on the bar adds a colour; drag a marker to move it.",
  "menu.editPoints": "Edit Points",
  "menu.breakApart": "Break Apart",
  "menu.fillHoles": "Fill Holes",
  "menu.fillHoleHere": "Fill This Hole",
  "menu.removeSubpathHere": "Remove This Part",
  "menu.join": "Join Paths",
  "menu.normalizePaths": "Clean Up Paths",
  "menu.smoothPaths": "Smooth Paths",
  "menu.exactPaths": "Make Circles and Lines Exact",
  "exact.none":
    "The selection has no ring, bar or round hole whose edge could be made exact.",
  "menu.removeBackground": "Remove Background",
  "menu.compareEngraving": "Compare Raster Methods…",
  "menu.series": "Series of Names…",
  "menu.nameInDesign": "Name in the Design…",
  "menu.namesList": "Names from a List…",
  "menu.peelTabs": "Add Peel Tabs",
  "menu.fingerBox": "Box with Finger Joints…",
  "menu.mechanism": "Hinge, Latch or Lock…",
  "menu.livingHinge": "Living Hinge for a Bend…",
  "menu.stretch": "Stretch…",
  "menu.keepSlots": "Fit the Slots or Scale…",
  "menu.assemble": "Assemble in 3D",
  "menu.foldingBox": "Folding Box…",
  "menu.card": "Greeting Card…",
  "menu.envelope": "Envelope…",
  "menu.qrCode": "QR Code…",
  "menu.barcode": "Barcode…",
  "menu.stamp": "As Stamp…",
  "menu.cakeTopper": "Cake Topper…",
  "menu.icon": "Icon…",
  "menu.template": "My Templates…",
  "menu.testGrid": "Material Test…",
  "series.title": "Series of Names",
  "series.make": "Make the Series",
  "series.cancel": "Cancel",
  "order.menu": "Prepare an Order…",
  "order.title": "Prepare an Order",
  "order.hint":
    "The selection, else the whole drawing, is the design. One line per order: columns named like a placeholder fill its texts, and a column Quantity says how many. The plates have the size of the artboard; each is saved as a file of xTool Studio.",
  "order.fields": "Placeholders: {fields}",
  "order.noFields":
    "The design has no placeholder such as {Name}: each line makes one copy, or as many as its column Quantity says.",
  "order.rows": "Orders",
  "order.load": "Load CSV…",
  "order.each": "Copies of each",
  "order.gap": "Gap (mm)",
  "order.turn": "May turn",
  "order.close": "Close",
  "order.save": "Save xTool Files…",
  "order.copies": "Copies",
  "order.plates": "Plates",
  "order.time": "Laser time",
  "order.price": "Price",
  "order.priceEach": "{total} ({each} each)",
  "order.noPrice": "none: no layer is lasered",
  "order.plate": "Plate {at}: {copies} pcs., {time}",
  "order.left":
    "{count} don't fit on a plate of {size} and are left out: make the artboard larger, or the design smaller.",
  "order.nothing":
    "There is nothing to make: draw or select a design, and order at least one.",
  "order.tooMany": "An order makes at most {max} copies at once.",
  "order.tooLarge": "The design is larger than a plate of {size}.",
  "order.notDrawn":
    "Not drawn into the design yet: {names}. Names from a List… draws them.",
  "order.drawnFields":
    "The column Name takes the names that are drawn into the design.",
  // A part larger than the machine, split into pieces that join.
  "split.title": "Split into Pieces",
  "split.hint":
    "{name} is {width} × {height} mm, larger than one piece may be. Drag a seam to where it suits you; the pieces fit together again.",
  "split.preview": "The part with its seams and the numbers of its pieces",
  "split.seam": "Seam {id}, {at} mm from the {side}",
  "split.side.left": "left",
  "split.side.top": "top",
  "split.joint": "Joint",
  "split.joint.puzzle": "Round knobs, hold without glue",
  "split.joint.dovetail": "Dovetails, hold without glue",
  "split.joint.fingers": "Fingers, to glue",
  "split.joint.straight": "Straight, to glue",
  "split.width": "Largest piece, width",
  "split.height": "Largest piece, height",
  "split.widthHint":
    "What the bed of the {machine} takes less its margin; smaller to send the pieces by post",
  "split.kerf": "Kerf",
  "split.kerfHint":
    "What the laser burns away: each edge of a seam makes up for half of it, so that the pieces fit tight",
  "split.kerfOnExport":
    "The layer {layer} has a kerf, which the export makes up for, so the seams don't as well.",
  "split.summary":
    "{pieces} pieces of at most {width} × {height} mm, {seams} {seams:seam|seams}.",
  "split.make": "Split",
  "split.done": "Split into pieces that join.",
  "split.other": "Other Seams…",
  "split.changed":
    "The drawing changed while its pictures were cut, so nothing was split. Try again.",
  "split.larger": "{name} is larger than the machine takes.",
  "split.warning":
    "Larger than the machine takes, whichever way it lies: split it into pieces that join, or make it smaller.",
  "split.reset": "Seams where Promptline puts them",
  "split.note.plain":
    "{count:Seam|Seams} {seams} {count:has|have} no room for a tab: glue {count:it|them}, best with a strip across the back.",
  "split.note.gaps":
    "{count:Seam|Seams} {seams} {count:passes|pass} a place too narrow for a tab: glue {count:it|them} there.",
  "split.note.numbers":
    "{name} keeps its shape but not its numbers: the inspector can't redraw it from them any more.",
  "split.refused.number":
    "The largest piece and the kerf are numbers of mm, the kerf {most} at most.",
  "split.refused.uncut":
    "{name} has nothing to cut: only a part that the laser cuts out can be split into pieces.",
  "split.refused.open":
    "The outline of {name} isn't closed, so it cuts out no part: close it first.",
  "split.refused.text":
    "The text {name} on the part has no outline, as its font isn't here: choose another font first.",
  "split.refused.locked": "{name} is locked: unlock it first.",
  "split.refused.variants":
    "The drawing has several variants: pick one of them first.",
  "split.refused.sides":
    "{name} is engraved on both sides, and its back would no longer lie under its pieces: split it before you draw the back.",
  "split.refused.over":
    "{name} reaches over plate {plate}, where other parts lie, some of them under it: move it to where nothing else lies, such as below the plates, so that none of them passes for a hole of it.",
  "split.refused.machine":
    "The {machine} cuts nothing: put the part onto a plate of a machine that cuts.",
  "split.refused.thin":
    "Fingers hold in material of {least} mm and more: take round knobs or dovetails.",
  "split.refused.small": "A piece is at least {least} mm each way.",
  "split.refused.fits":
    "{name} is {width} × {height} mm and fits in one piece of {across} × {down} mm: there is nothing to split.",
  "split.refused.turn":
    "{name} fits in one piece once it is turned by {angle}°: turn it instead.",
  "split.refused.narrow":
    "There is no place to split it that would hold: the widest strip of material there is only {width} mm.",
  "split.refused.range":
    "Seam {seam} has to lie between {from} and {to} mm, or a piece gets larger than the bed.",
  "split.refused.pieces":
    "It would take more than {most} pieces: make the part smaller or a piece larger.",
  "split.refused.crossed":
    "The outline crosses itself, so the pieces wouldn't be the part any more: unite its shapes first.",
  "split.refused.plates":
    "The pieces find no plate: the drawing takes {most} plates at most.",
  "order.saved": "Saved: {count} files of xTool Studio. The folder opens.",
  "order.savedOne": "Saved: 1 file of xTool Studio. The folder opens.",
  "order.folder": "Choose a Folder for the xTool Files",
  "order.plateFile": "{name} – plate {at} of {of}",
  "xtool.saveFirst":
    "Save the project first: the file for xTool Studio goes beside it",
  "solidcraft.saveFirst": "Save the project first: the 3D model goes beside it",
  "order.toPlates": "Put on the Plates",
  "order.toPlatesHint":
    "Lays the copies onto the plates of the drawing in place of the design, to laser plate by plate; Undo takes it back.",
  "order.noFont":
    "The font {font} of the design can't be read here, so its texts can't take the words of the orders.",
  "order.notSaved": "The files of the order couldn't be saved.",
  "series.rows": "Names",
  "series.hint":
    "The design once for each name of a list: the name fitted where the words of its text are, the copies nested onto the plates",
  "series.fields":
    "One name per line, or a table whose first line names its columns, such as a CSV. Each name makes a copy of the design.",
  "series.load": "Load CSV…",
  "series.namesInto": "Names into",
  "series.column": "Column “{column}”",
  "series.noText": "— none —",
  "series.fit": "Fit",
  "series.fitBox": "Into the width of the text",
  "series.fitShape": "Into “{shape}”",
  "series.fitNone": "Keep the size",
  "series.width": "Width",
  "series.widthHint":
    "The width in mm that a name may take at most; the width of the text of the design where it is empty",
  "series.nest": "Nest onto plates",
  "series.nestHint":
    "The copies nested by their shapes onto as many plates as they need; else in rows on the artboard",
  "series.empty": "Paste names, one per line.",
  "series.planning": "Checking the names…",
  "series.planFine":
    "{count} {count:name, which doesn't shrink a lot|names, none shrinks a lot}",
  "series.planCount": "{count} {count:name|names}",
  "series.planShrunk": "{count} {count:shrinks|shrink} a lot",
  "series.planMissing": "{count} with characters the font lacks",
  "series.planUnfitted": "{count} {count:doesn't|don't} fit into the shape",
  "series.lacks": "lacks {characters}",
  "series.noFit": "not in the shape",
  "series.more": "and {count} more",
  "series.failed": "The series wasn't made: {why}",
  "series.quoted": "“{words}”",
  "series.percent": "{percent}%",
  "series.tooMany": "At most {max} names at once",
  "series.chooseText": "Choose the text that takes the names.",
  "series.noName": "Row {line} has nothing in the column “{column}”.",
  "series.badWidth": "The width is a number of mm above 0.",
  "series.left":
    "{count} didn't fit on the artboard; make it larger, or make fewer at once.",
  "series.onPieces": "On the pieces found ({count})",
  "series.onPiecesHint":
    "Each line onto a piece of its own that the camera of the X1 found, in its middle, turned with it, smaller where it must be",
  "series.noPieces":
    "A photo of the bed that finds the material shows the pieces to lay the lines onto",
  "series.unplaced": "No piece was left for {names}",
  "menu.importPicture": "Import a Picture…",
  "phone.menu": "Phone…",
  "menu.chatFind": "Search the Chat",
  "menu.dictate": "Dictate a Message",
  "menu.chatMedia": "Pictures and PDFs of the Chat",
  "phone.title": "Phone",
  "phone.button": "Phone",
  "phone.on": "Phones in the home network may reach Promptline",
  "phone.problem": "The phone can't reach Promptline: {problem}",
  "phone.offHint":
    "Turn it on, then scan the QR code with the camera of your phone. Your phone sees the chat and the canvas in its browser, and writes to the agent from the sofa.",
  "phone.noNetwork":
    "This computer is in no home network. Connect it to your Wi-Fi.",
  "phone.paused":
    "A wrong code was typed five times, so the last code no longer pairs a phone. A new one comes in a moment.",
  "phone.others": "Other addresses of this computer: {list}",
  "phone.scan":
    "Scan the code with the camera of your phone, in the same Wi-Fi as this computer. It pairs one phone and works for {minutes} min.",
  "phone.connected": "Phones with the page open: {count}",
  "phone.since": "since {date}",
  "phone.lastUsed": "last used {date}",
  "phone.openNow": "page open now",
  "phone.removeNamed": "Remove {name}",
  "phone.remove": "Remove",
  "phone.none": "No phone is paired yet.",
  "phone.phones": "Paired phones",
  "phone.note":
    "Only phones in your home network that scanned the code reach Promptline. The first time, Windows may ask whether Promptline may use the network: allow it for private networks.",
  "phone.done": "Done",
  "phone.chat": "Chat",
  "phone.canvas": "Canvas",
  "phone.photo": "Add photos",
  "phone.send": "Send",
  "phone.stop": "Stop",
  "phone.undo": "Undo",
  "phone.redo": "Redo",
  "phone.fit": "Fit the artboard",
  "phone.prompt": "Message to the agent",
  "phone.pairHint":
    "This phone isn't paired. In Promptline on your computer, choose File → Phone…, then scan the QR code or type its six digits here.",
  "phone.dropPhoto": "Remove {name}",
  "phone.photoComing": "A photo is being made ready",
  "phone.filesFull":
    "A message takes {count} photos and sketches at most. Take one away first.",
  "phone.filesLeft":
    "Left out: {left}. A message takes {count} photos and sketches at most.",
  "phone.filesUnread": "Photos that this browser can't read: {count}",
  "phone.typeCode": "Or type this code on the phone:",
  "phone.codeLabel": "The code from the computer",
  "phone.pairButton": "Pair",
  "phone.pairWrong":
    "This code is wrong or ran out. The window on the computer shows the current one.",
  "phone.installIos":
    "Tip: Share → Add to Home Screen puts Promptline Lite on your home screen as an app. There, type the code of the computer once.",
  "phone.installAndroid":
    "Tip: ⋮ → Add to Home screen puts Promptline Lite on your home screen.",
  "phone.installClose": "Close the tip",
  "phone.away":
    "Promptline on the computer can't be reached. Once it runs there again, this page connects by itself.",
  "phone.awayRetry": "Try Again",
  "phone.failed": "Not done: Promptline on the computer can't be reached.",
  "phone.linkOn": "Connected to Promptline",
  "phone.linkConnecting": "Connecting to Promptline …",
  "phone.linkOff": "Not connected to Promptline",
  "phone.sending": "Sending …",
  "phone.older": "Load Older Messages",
  "phone.chooseFailed": "The picture couldn't be chosen. Try it in the window.",
  "phone.notSentAway":
    "Not sent: Promptline on the computer can't be reached. Your message is still here. Tap Send again once Promptline is back.",
  "phone.notSentLarge":
    "Not sent: the photos are too large together. Take one away and send again.",
  "phone.notSentNoWindow":
    "Not sent: the window of Promptline isn't open on the computer. Your message is still here. Tap Send again once the window is open.",
  "phone.notSentRefused": "Not sent: Promptline didn't take the message.",
  "phone.replies": "Answers to send",
  "phone.noteDone": "Promptline is done",
  "phone.noteAsks": "Promptline asks you",
  "phone.noteFailed": "Promptline couldn't go on",
  "phone.noteDoneMessage": "The agent finished its turn.",
  "phone.noteTestTitle": "Promptline",
  "phone.noteTest": "This is how Promptline tells you that the agent is done.",
  "phone.sound": "Sound and vibration when the agent is done",
  "phone.ask": "Write about them ({count})",
  "phone.askHint":
    "On to the chat, to write what to do with the objects you tapped",
  "phone.notifyTitle": "Push through Home Assistant",
  "phone.notifyHint":
    "When the agent is done or asks while no window and no page of a phone is in front, the Home Assistant app on your phone says so, and a tap opens the page. Make a long-lived token in Home Assistant under your profile, Security; the service is the notify service of your phone.",
  "phone.notifyUrl": "Address",
  "phone.notifyService": "Notify service",
  "phone.notifyToken": "Token",
  "phone.notifyTokenSaved": "Saved in the keychain",
  "phone.notifySave": "Save",
  "phone.notifyTest": "Try",
  "phone.notifyRemove": "Remove",
  "phone.notifySaved": "Saved.",
  "phone.notifySent": "Sent: look at your phone.",
  "phone.notifyFailed": "Home Assistant didn't take it: {message}",
  "phone.notifyAddress":
    "Takes an address such as http://homeassistant.local:8123 and a service such as mobile_app_pixel_8.",
  "phone.notifyMissing": "Save the address, the service and the token first.",
  "phone.bedPhoto": "Photo of the bed by the X1",
  "phone.bedPhotoTaking": "The X1 takes a photo of the bed …",
  "phone.bedPhotoTaken": "The photo of the bed is under the drawing.",
  "phone.bedPhotoFailed": "No photo of the bed: {message}",
  "phone.look": "As lasered, in the material",
  "phone.lookFailed":
    "The picture as lasered didn't come. You see the plain drawing.",
  "phone.project": "Project",
  "phone.tabRefused":
    "Not now: an agent or a device is at work, or the tab was closed.",
  "phone.library": "Recipes and templates",
  "phone.recipes": "Recipes",
  "phone.templates": "Templates",
  "phone.run": "Run",
  "phone.back": "Back",
  "phone.close": "Close",
  "phone.runGone": "This recipe or template is gone.",
  "phone.templatePlaced": "{name} is on the canvas.",
  "add.shapes": "Shapes",
  "add.paper": "Cards & paper",
  "add.hint.polygon":
    "A regular shape with as many corners as you like; the inspector changes them.",
  "add.hint.star":
    "A star whose points and inner radius the inspector changes.",
  "add.hint.qr-code":
    "A QR code of a text, a web address, a Wi-Fi network or a contact, to engrave.",
  "add.hint.barcode":
    "A barcode, Code 128 or EAN-13, or a DataMatrix, to engrave.",
  "add.hint.finger-box":
    "The sides of a box that plug together, for the thickness of your material.",
  "add.hint.mechanism":
    "A hinge for a lid, a sliding latch or a number lock with its code, that moves in your material.",
  "add.hint.hinge":
    "Rows of slits that make a stiff sheet bend, such as plywood.",
  "add.hint.puzzle":
    "A jigsaw puzzle to cut, over an area or the picture selected: its pieces, knobs and frame to set.",
  "add.hint.gear":
    "A gear with real teeth, its number of teeth and its size to set.",
  "add.hint.dovetail": "Two boards that interlock with dovetails.",
  "add.hint.tslot":
    "The slot of a screw and its nut, to cut into the edge of a board.",
  "add.hint.tag": "A tag with round corners and a hole to hang it.",
  "add.hint.coaster": "A round coaster with a scalloped or a plain edge.",
  "add.hint.cake-topper":
    "A name on one stake or two, its letters joined into one piece, to cut.",
  "add.hint.slot":
    "A slot with round ends, for a screw that slides or a strap.",
  "add.hint.folding-box":
    "A box of board with a tuck at each end, its folds scored",
  "add.hint.card": "A card folded once, its fold scored",
  "add.hint.envelope": "An envelope for a card of a size",
  "add.hint.test-grid":
    "Squares of different power and speed: lasered once, they show the best values for a material.",
  "add.hint.kerf-test":
    "A comb of slots and a tab to cut: the slot that holds the tab tight tells the kerf of the material.",
  "add.hint.registration":
    "Dots in the corners that the camera finds to lay the cut onto a print, for stickers.",
  "add.hint.align-marks":
    "Three marks that the O1 prints beside a design, which the X1 or the C1 finds to cut its lines on the print.",
  "add.hint.import":
    "A photo, a drawing or a project of xTool Studio from your computer, to engrave, to cut or to trace.",
  "add.hint.icon":
    "A free icon, such as a heart or a tree, found by its name, to cut or engrave.",
  "icons.title": "Icons",
  "icons.search": "Search the icons",
  "icons.placeholder": "Heart, tree, star…",
  "icons.size": "Size",
  "icons.layer": "Layer",
  "icons.loading": "Loading the icons…",
  "icons.failed": "The icons didn't load.",
  "icons.none": "No icon fits “{query}”.",
  "icons.credit": "Icons of Lucide, ISC licence",
  "icons.refusedSize": "The size takes a number above 0 mm, at most {max} mm.",
  "icons.locked": "Every layer is locked; unlock one first.",
  "add.hint.template":
    "Your own designs, such as a door sign, kept with their fields and put in again with new words.",
  "templates.title": "My Templates",
  "templates.name": "Name of the template",
  "templates.saveSelection": "Save Selection",
  "templates.saveAll": "Save Drawing",
  "templates.empty":
    "No templates yet. Select a design, give it a name and save it here.",
  "templates.insert": "Insert",
  "templates.rename": "Rename {name}",
  "templates.delete": "Delete {name}",
  "templates.fields": "{name} with",
  "templates.noFields": "{name} has no fields; it comes in as it is.",
  "templates.nameFirst": "Give the template a name first.",
  "templates.drawn":
    "Another name is drawn as a picture in the look of the design and made into its outline; that takes a few minutes and a picture of your plan.",
  "lettering.title": "Name in the Design",
  "lettering.hint":
    "Draw a frame round the name, with room above and below for tall letters. Another name is drawn as a picture in the same look and made into the outline, so no font is needed; all outside the frame stays as it is.",
  "lettering.paper":
    "The design with the frame round its name; drag to draw it, move it with the arrow keys and size it with Shift and the arrow keys",
  "lettering.now": "Stands there now",
  "lettering.nowHint": "As it is written in the design",
  "lettering.new": "New name",
  "lettering.newHint": "Empty: only mark the name",
  "lettering.template": "Save as template",
  "lettering.templateHint": "Its name, such as Family Sign",
  "lettering.keep": "Save",
  "lettering.draw": "Draw New Name",
  "lettering.remove": "Remove Mark",
  "lettering.change": "Change Name…",
  "lettering.none": "Select the design that holds the name first, as one path.",
  "lettering.textFirst": "Say first which name stands there now.",
  "lettering.saved":
    "“{name}” is in My Templates and asks for the name from now on.",
  // A list of names, each drawn into the design by the picture model.
  "names.title": "Names from a List",
  "names.design": "For the design with the name “{name}”.",
  "names.template": "For the template “{template}” with the name “{name}”.",
  "names.hint":
    "One name per line, or a table from a spreadsheet: its column Quantity says how many. The picture model draws each name once, in the hand of the design.",
  "names.fields": "Further columns fill the texts of the design: {fields}.",
  "names.drafts": "Drafts per name",
  "names.draftsHint":
    "The best of them is taken, and you can take another; one draft takes half the pictures.",
  "names.empty": "Type the names or load a CSV.",
  "names.pieces":
    "{pieces} {pieces:piece|pieces}, {names} {names:name|different names}.",
  "names.planPlan":
    "{count} {count:name is|names are} new: {pictures} {pictures:picture|pictures} of your ChatGPT plan, about {time}.",
  "names.planCost":
    "{count} {count:name is|names are} new: {pictures} {pictures:picture|pictures} for about {cost}, about {time}.",
  "names.planKey":
    "{count} {count:name is|names are} new: {pictures} {pictures:picture|pictures} on your own key, whose provider gives no price beforehand, about {time}.",
  "names.planKnown":
    "{count} {count:was|were} drawn before and {count:costs|cost} nothing.",
  "names.planNone": "Every name is drawn; nothing more is needed.",
  "names.seconds": "{count} seconds",
  "names.minutes": "{count} {count:minute|minutes}",
  "names.skippedEmpty":
    "{count:Row|Rows} {rows} {count:has|have} no name and {count:stays|stay} out.",
  "names.skippedLong":
    "{count:Row|Rows} {rows} {count:is|are} longer than {max} characters and {count:stays|stay} out.",
  "names.draw": "Draw {count} {count:Name|Names}",
  "names.goOn": "Go On with {count} {count:Name|Names}",
  "names.stop": "Stop",
  "names.running": "Name {at} of {of}: “{name}” …",
  "names.starting": "The first name is on its way …",
  "names.meanwhile":
    "You can close this and work on; the chat says when they are there.",
  "names.stopped": "Stopped: {why}",
  "names.resets": "It starts anew: {time}.",
  "names.check":
    "Read each name letter by letter: the picture model can misspell.",
  "names.list": "The names in the design",
  "names.state.new": "not drawn yet",
  "names.state.waiting": "waiting",
  "names.state.drawing": "being drawn …",
  "names.state.done": "done",
  "names.state.look": "{count} pieces, please look",
  "names.state.lookHint":
    "The design falls into more pieces than before: a part of the name has no hold.",
  "names.state.failed": "didn't work",
  "names.state.out": "left out",
  "names.state.own": "the name of the design",
  "names.again": "Draw Again",
  "names.next": "Another Draft",
  "names.larger": "Show larger",
  "names.quantity": "Quantity",
  "names.draft": "Draft {at} of {of}",
  "names.out": "Leave Out",
  "names.in": "Take In",
  "names.act": "{act}: {name}",
  "names.missing":
    "{count} {count:name isn't|names aren't} drawn yet and {count:stays|stay} out.",
  "names.lay": "Lay {count} on Plates",
  "names.layNone": "Lay on Plates",
  "names.laid":
    "{count} {count:piece|pieces} with names on {plates} {plates:plate|plates}.",
  "names.left":
    "{count} fit on no plate: make the artboard larger or the design smaller.",
  "names.none":
    "Mark first where the name stands in the design: Name in the Design…",
  "names.several":
    "The design has several marked names, and a list gives each piece one.",
  "names.chatDrawn": "{count} {count:name is|names are} drawn into the design.",
  "names.chatNext":
    "Read {count:it|them} letter by letter in Names from a List…, then lay {count:it|them} onto the plates there.",
  "names.chatLoose":
    "The design falls into more pieces with {names}: take another draft or draw again.",
  "names.chatFailed": "It didn't work for {names}.",
  "names.chatStopped": "The list stopped: {why}",
  "names.chatCancelled": "The list was stopped.",
  "names.chatLeft":
    "{count} {count:name is|names are} left; one click in Names from a List… goes on.",
  "names.chatLocal":
    "It runs without the agent of the chat, one name after the other. Names from a List… shows each as it comes: read them there, then lay them onto the plates.",
  "names.chatThere":
    "All {count} names are drawn already and cost nothing. Read them in Names from a List…, then lay them onto the plates there.",
  "variants.title": "Variants",
  "variants.take": "Take Variant {name}",
  "variants.hint": "Keeps this variant on the artboard; the others go.",
  "plates.title": "Plates",
  "plates.plate": "Plate {at}",
  "plates.named": "Plate {at} · {name}",
  "plates.front": "front",
  "plates.back": "back",
  "plates.rename": "Name of plate {at}",
  "plates.tag":
    "Makes plate {at} the one shown, which xTool Studio opens. A double click names it.",
  "plates.namePlaceholder": "Plate {at}: a name, such as Oak",
  "plates.summary": "{count} {count:part|parts} · {time}",
  "plates.parts": "{count} {count:part|parts}",
  "plates.empty": "empty",
  "plates.show":
    "Shows plate {at}, which xTool Studio opens: {what}. A double click names it.",
  "plates.add": "Add a plate beside the last",
  "plates.addShort": "Plate",
  "plates.earlier": "Earlier plates",
  "plates.later": "Later plates",
  "plates.remove": "Remove the empty plate {at}",
  "plates.of": "Plate {at} of {of}",
  "plates.next": "Next Plate",
  "plates.bedUnder": "The photo of the bed lies under plate {at}.",
  "plates.bedHere": "Move It Under Plate {at}",
  "plates.openOne": "Open Plate {at} in xTool Studio",
  "plates.nested": "Nested onto {plates} plates.",
  "plates.nestedOne": "Nested onto one plate.",
  "templates.taken": "The library has a template {name} already.",
  "templates.deleteDetail":
    "The template goes for good. The drawings that it is in stay as they are.",
  "templates.replaceAsk": "Replace the template “{name}”?",
  "templates.replaceDetail":
    "A template of this name is there already; what it holds now goes for good.",
  "templates.replace": "Replace",
  "grid.title": "Material test",
  "grid.hint":
    "A cell for each power and speed, each on a layer of its own with its values. Laser it once in xTool Studio on a rest of the material, then click the best cell and choose “Save as Preset…”.",
  "grid.process": "Process",
  "grid.power": "Power",
  "grid.powerHint": "From the lowest to the highest power, in percent",
  "grid.powerSteps": "Rows of power",
  "grid.speed": "Speed",
  "grid.speedHint": "From the slowest to the fastest speed, in mm/s",
  "grid.speedSteps": "Columns of speed",
  "grid.passes": "Passes",
  "grid.cell": "Size of a cell",
  "grid.gap": "Space between",
  "grid.label": "Title (optional)",
  "grid.labelHint": "e.g. Birch plywood 3 mm",
  "grid.axisPower": "Power (%)",
  "grid.axisSpeed": "Speed (mm/s)",
  "grid.make": "Add the test",
  "grid.summary": "{count} cells, about {width} × {height} mm",
  "grid.refusedPower": "The power is 1 to 100 %.",
  "grid.refusedSpeed": "The speed is 0.1 to 1000 mm/s.",
  "grid.refusedSteps": "Rows and columns are 1 to {most}.",
  "grid.refusedPasses": "The passes are 1 to 50.",
  "grid.refusedCell": "A cell is 2 to 100 mm, the space 0 to 50 mm.",
  "grid.material": "Material",
  "grid.noMaterial": "No material",
  "kerf.title": "Kerf test",
  "kerf.hint":
    "A comb of slots and a tab, cut without making up for the kerf. Each slot is narrower than the tab by twice the kerf that its number says. Cut it in xTool Studio and push the tab into the slots: the narrowest it still goes into, tight, tells the kerf.",
  "kerf.module": "Laser module",
  "kerf.moduleHint":
    "The module of the X1 that cuts the test: each burns away another width, so the kerf is kept for this one alone",
  "kerf.noValues":
    "Promptline knows no power and speed for this material on this module: set them on the layer Kerf test before you cut, as a test grid to cut shows them",
  "kerf.range": "Kerf",
  "kerf.rangeHint": "From the widest to the narrowest slot, in mm",
  "kerf.step": "Step",
  "kerf.tab": "Width of the tab",
  "kerf.depth": "Depth of the slots",
  "kerf.unit": "Kerf (mm)",
  "kerf.summary": "{count} slots, about {width} × {height} mm",
  "kerf.refusedRange":
    "The kerf goes from 0 to 2 mm, the step above 0, at most {most} slots.",
  "kerf.refusedTab":
    "The tab is wider than twice the largest kerf and 1 mm, at most 50 mm; the slots go 3 to 50 mm deep.",
  "test.grid": "Material test",
  "test.kerf": "Kerf test",
  "test.gridHint":
    "After lasering, click the best cell, then “Save as Preset…”.",
  "test.cell": "{power} %, {speed} mm/s, {passes}×",
  "test.cellPicked":
    "Cell {power} %, {speed} mm/s, {passes}×. “Save as Preset…” keeps its values for {material}.",
  "test.kerfHint":
    "Push the tab into the slots: the narrowest it still goes into, tight, tells the kerf. Click its number to keep it for {material} cut by the {module}.",
  "test.kerfNow": "The kerf is {kerf} now.",
  "test.kerfKeep": "Keep {kerf} as the kerf of {material} on the {module}",
  "test.kerfKept": "The kerf of {material} on the {module} is {kerf} now.",
  "test.applyKerfLayers": "Apply to the design",
  "test.applyKerfOne": "Apply to the design: 1 part",
  "test.applyKerf": "Apply to the design: {count} {count:part|parts}",
  "kerfApply.title": "Apply {kerf} to the design?",
  "kerfApply.group": "{name} {from} → {to}",
  "kerfApply.layer": "the layer {name} {from} → {to}",
  "kerfApply.parameter": "the parameter {name} {from} → {to}",
  "kerfApply.detail": "Each takes it where it lies: {changes}.",
  "kerfApply.changed": "{name} stays as it is: its parts were changed by hand.",
  "kerfApply.refused":
    "{name} stays as it is: its numbers don't take this kerf.",
  "kerfApply.inlay":
    "{name} keeps the kerf that it was made with: make the inlay again where its insert has to fit.",
  "kerfApply.piece":
    "{name} was split with another kerf and keeps it: undo the split and split it again where its pieces have to fit.",
  "kerfApply.undo": "Undo takes it back.",
  "kerfApply.done": "The design takes the kerf of {kerf} now.",
  "kerfApply.none": "Nothing to bring to the kerf",
  "kerfApply.noneDetail":
    "Once the kerf of the drawing's material is measured, by the slot of a kerf test that fits or typed in under Materials…, the boxes, hinges, latches and locks with a kerf of their own and the layers to cut with a kerf take it here. Nothing of this design waits for a measured kerf now.",
  "test.missing": "{material} isn't in the library on this computer.",
  "test.chooseMaterial":
    "Choose the material of the drawing first, to keep what the test shows.",
  "code.title": "QR code or barcode",
  "code.type": "Kind",
  "code.type.qr": "QR code",
  "code.type.datamatrix": "DataMatrix",
  "code.type.code128": "Code 128",
  "code.type.ean13": "EAN-13",
  "code.kind": "Content",
  "code.kind.text": "Text or address",
  "code.kind.wifi": "Wi-Fi network",
  "code.kind.contact": "Contact",
  "code.text": "Text or address",
  "code.text.code128": "Text",
  "code.text.ean13": "Digits",
  "code.placeholder.ean13": "12 or 13 digits",
  "code.ssid": "Network",
  "code.password": "Password",
  "code.security": "Security",
  "code.security.WPA": "WPA, WPA2, WPA3",
  "code.security.WEP": "WEP",
  "code.security.nopass": "None",
  "code.hidden": "Hidden network",
  "code.name": "Name",
  "code.organization": "Company",
  "code.phone": "Phone",
  "code.email": "Email",
  "code.url": "Website",
  "code.address": "Address",
  "code.size": "Size",
  "code.width": "Width",
  "code.height": "Height of the bars",
  "code.correction": "Correction",
  "code.level": "{percent} % may be lost",
  "code.quiet": "Quiet zone",
  "code.modules": "modules",
  "code.label": "Text under the bars",
  "code.invert": "Inverted",
  "code.invertHint":
    "Inverted engraves the light modules and the quiet zone, for slate or anodised aluminium, which the laser makes lighter.",
  "code.make": "Add",
  "code.apply": "Apply",
  "code.edit": "Edit Code…",
  "code.empty": "The code needs a text.",
  "code.emptySsid": "A Wi-Fi code needs the name of the network.",
  "code.emptyName": "A contact needs a name.",
  "code.refusedSize": "The size is above 0 and at most {most} mm.",
  "code.refusedQuiet": "The quiet zone is 0 to {most} modules.",
  "code.refused": "These values make no code.",
  "code.refused.tooLong": "The text is too long for this code.",
  "code.refused.ascii":
    "Code 128 takes letters without accents, digits, spaces and signs such as - or /.",
  "code.refused.latin1": "A DataMatrix takes no € and no emoji.",
  "code.refused.digits": "An EAN-13 has 12 digits, or 13 with its check digit.",
  "code.refused.check": "The check digit of this EAN-13 is {check}.",
  "code.refused.font": "The font is still loading.",
  "code.name.qr": "QR code",
  "code.name.datamatrix": "DataMatrix",
  "code.name.code128": "Barcode",
  "code.name.ean13": "EAN-13",
  "stamp.title": "Rubber Stamp",
  "stamp.margin": "Margin",
  "stamp.handle": "Notch at the top",
  "stamp.hint":
    "The selection comes mirrored, so that the stamp prints it the right way round; everything around it inside the frame is engraved away, and the frame is cut out. The notch shows which way up the stamp goes onto its handle. The drawing takes the material chosen.",
  "stamp.make": "Make Stamp",
  "stamp.refused": "The margin is above 0 and at most {most} mm.",
  "stamp.nothing":
    "The selection has nothing that a stamp raises: a shape with a fill or a stroke, or a text.",
  "stamp.name.group": "Stamp",
  "stamp.name.engraving": "Stamp engraving",
  "stamp.name.outline": "Stamp outline",
  "menu.polygon": "Polygon",
  "menu.star": "Star",
  "menu.hinge": "Living Hinge",
  "menu.puzzle": "Jigsaw Puzzle",
  "menu.gear": "Gear",
  "menu.kerfTest": "Kerf Test…",
  "menu.applyKerf": "Apply the Material's Kerf to the Design",
  "menu.savePreset": "Save as Preset…",
  "menu.dovetail": "Dovetail Joint",
  "menu.tslot": "T-Slot for a Screw",
  "menu.tag": "Tag",
  "menu.coaster": "Coaster",
  "menu.slot": "Slot",
  "box.title": "Box with finger joints",
  "box.width": "Width",
  "box.depth": "Depth",
  "box.height": "Height",
  "box.thickness": "Thickness of the material",
  "box.finger": "Width of a finger",
  "box.fingerAuto": "3 × the thickness",
  "box.kerf": "Kerf of the laser",
  "box.outer": "Sizes outside the material",
  "box.lid": "With a lid",
  "box.hinged": "Lid on a hinge, without fingers",
  "box.make": "Make",
  "folding.box": "Folding box",
  "folding.card": "Greeting card",
  "folding.envelope": "Envelope",
  "folding.length": "Length",
  "folding.width": "Width",
  "folding.height": "Height",
  "folding.thickness": "Board",
  "folding.glue": "Glue flap",
  "folding.fold": "Fold",
  "folding.side": "At the side",
  "folding.top": "At the top",
  "folding.cardWidth": "Card width",
  "folding.cardHeight": "Card height",
  "folding.hint.box":
    "The sizes inside. The outline is cut and the folds scored: pressed on the C1, engraved lightly on the X1.",
  "folding.hint.card":
    "The size folded. The outline is cut and the fold scored: pressed on the C1, engraved lightly on the X1.",
  "folding.hint.envelope":
    "The size of the card, which gets 3 mm of room on each side. The outline is cut and the folds scored.",
  "folding.make": "Add",
  "folding.refused": "{field} takes a number of mm above 0 and at most {most}.",
  "folding.refusedBox":
    "The board is thinner than a quarter of the length and of the width, and the glue flap at most as wide as the width.",
  "folding.outline": "outline",
  "folding.folds": "folds",
  "folding.scoreLayer": "Score",
  "folding.sideHint": "The card folds at its left side, as a book opens",
  "folding.topHint": "The card folds at its top",
  "box.refused": "{field} takes a number of mm, more than 0.",
  "box.narrow":
    "A finger is at least as wide as the material is thick: {least} mm.",
  "mechanism.title": "Hinge, latch or lock",
  "mechanism.kind": "Kind",
  "mechanism.pin-hinge": "Pin hinge for a lid",
  "mechanism.latch": "Sliding latch",
  "mechanism.number-lock": "Number lock",
  "mechanism.thickness": "Thickness of the material",
  "mechanism.clearance": "Play of what moves",
  "mechanism.kerf": "Kerf of the laser",
  "mechanism.kerfAuto": "As the layer",
  "mechanism.knuckles": "Knuckles",
  "mechanism.radius": "Radius of a knuckle",
  "mechanism.radiusAuto": "The least that holds",
  "mechanism.pin": "Bought round pin",
  "mechanism.pinAuto": "Square pin from the sheet",
  "mechanism.opening": "Opens by",
  "mechanism.width": "Width of the bolt",
  "mechanism.length": "Length of the bolt",
  "mechanism.travel": "Travel into the keeper",
  "mechanism.code": "Code",
  "mechanism.diameter": "Diameter of a disc",
  "mechanism.hint.pin-hinge":
    "Knuckles on the lid and on the back of the box in turn, and a pin through them. The 3D view turns the lid on it.",
  "mechanism.hint.latch":
    "A bolt in a track on the front of the box that slides up into a keeper on the lid, with a knob and a grip to slide it.",
  "mechanism.hint.number-lock":
    "A disc with the digits 0 to 9 for each digit of the code, on a square axle between two side plates; the bar drops into their notches when the code is set.",
  "mechanism.make": "Make",
  "mechanism.refused": "{field} takes a number, more than 0.",
  "mechanism.refused.thickness":
    "The material of a kit is {least} to {most} mm thick.",
  "mechanism.refused.kerf": "The kerf is 0 to 1 mm.",
  "mechanism.refused.wideKerf":
    "The kerf is as wide as the holes of {most} mm: give the width of the cut, such as 0.15 mm.",
  "mechanism.refused.clearance": "The play is 0 to {most} mm.",
  "mechanism.refused.knuckles": "A pin hinge has 2 to 15 knuckles.",
  "mechanism.refused.radius":
    "The radius of a knuckle is more than 0 and up to 100 mm.",
  "mechanism.refused.pin": "A bought pin is more than 0 and up to 50 mm thick.",
  "mechanism.refused.opening":
    "A lid opens by more than 0 and up to 180 degrees.",
  "mechanism.refused.thinKnuckles":
    "The knuckles would break round the pin: {thickness} mm material needs a radius of {least} mm at least.",
  "mechanism.refused.latch":
    "The bolt is up to 100 mm wide and 500 mm long, and slides up to 200 mm.",
  "mechanism.refused.narrowBolt":
    "The bolt would break beside its knob: {thickness} mm material needs a width of {least} mm at least.",
  "mechanism.refused.shortTravel":
    "The bolt slides less far into the keeper than the material is thick: a travel of {least} mm at least.",
  "mechanism.refused.shortBolt":
    "The bolt would break at the ends of the slot of its knob: {thickness} mm material needs a length of {least} mm at least.",
  "mechanism.refused.diameter":
    "The discs are more than 0 and up to 300 mm across.",
  "mechanism.refused.smallDiscs":
    "The discs leave too little room for digits that can be read: a diameter of {least} mm at least.",
  "mechanism.refused.tight":
    "What turns or slides would jam: it needs {least} mm of play at least.",
  "mechanism.refusedZero": "{field} takes a number, 0 or more.",
  "mechanism.refusedCode": "The code takes 1 to 6 digits.",
  "living.title": "Living hinge by its bend",
  "living.line": "Line of the bend",
  "living.down": "Down the part",
  "living.across": "Across the part",
  "living.radius": "Radius of the bend",
  "living.angle": "Angle of the bend",
  "living.hint":
    "The slits go where the part bends: as long as the middle of the {thickness} mm material round the bend, and out over both edges. From a radius of about {free} mm on they leave room for the bend; a tighter one strains the material, so try it on a scrap first.",
  "living.make": "Make",
  "living.refused": "{field} takes a number, more than 0.",
  "living.refusedAngle":
    "The bend takes an angle of more than 0 and up to 360 degrees.",
  "living.refusedTight":
    "A bend of {radius} mm is tighter than {thickness} mm material bends: a radius of {thickness} mm at least.",
  "topper.title": "Cake topper",
  "topper.text": "Name",
  "topper.placeholder": "Happy Birthday",
  "topper.font": "Font",
  "topper.height": "Height of the capitals",
  "topper.stakes": "Stakes",
  "topper.oneStake": "One in the middle",
  "topper.twoStakes": "Two",
  "topper.stakeLength": "Length of the stakes",
  "topper.stakeWidth": "Width of the stakes",
  "topper.point": "Length of the point",
  "topper.bar": "Bar under the letters",
  "topper.make": "Make",
  "topper.empty": "The topper needs a name, on one line.",
  "topper.none": "None of the letters draws in this font.",
  "stretch.title": "Stretch",
  "stretch.axis": "Direction",
  "stretch.down": "Down",
  "stretch.across": "Across",
  "stretch.by": "By",
  "stretch.byHint": "20 longer, -20 shorter",
  "stretch.at": "Cut at",
  "stretch.auto": "Automatic",
  "stretch.hint":
    "Everything beyond the cut moves; only straight lines may cross it, such as the stakes of a topper. Without a place, Promptline cuts in the middle of the longest straight stretch.",
  "stretch.make": "Stretch",
  "stretch.refusedBy":
    "Give how far it stretches in mm: more than 0 lengthens, less than 0 shortens.",
  "stretch.refusedAt":
    "Where it cuts takes a number of mm on the artboard, or stays empty.",
  "slots.title": "Fit the slots or scale",
  "slots.scale": "Scale",
  "slots.width": "Width",
  "slots.height": "Height",
  "slots.thickness": "Thickness of the material",
  "slots.from": "Width of the slots now",
  "slots.none": "No slots",
  "slots.fit": "Fit",
  "slots.fitKeep": "As drawn",
  "slots.hint":
    "Slots stay as wide as the material and tabs stand out as far; everything else scales. For a kit drawn for another thickness, leave the size empty: only its slots and tabs come to the material. A fit makes every slot that much wider than the material.",
  "slots.make": "Apply",
  "slots.oneSize":
    "Give one size, a scale in %, a width or a height, or a thickness of the material other than the width of the slots.",
  "slots.byNumbers":
    "A box or a kit draws its slots from its numbers: change its thickness in the inspector instead.",
  "slots.noneSoWide":
    "Nothing selected has a slot or a tab of about {size} mm that would change.",
  "slots.refused": "{field} takes a number more than 0.",
  "slots.refusedFit":
    "The fit takes a number of mm that leaves the slots wider than 0, or stays empty.",
  "field.sides": "Sides",
  "field.points": "Points",
  "field.stepUp": "Up by 1 (Shift: 10, Alt: 0.1)",
  "field.stepDown": "Down by 1 (Shift: 10, Alt: 0.1)",
  "field.radius": "Radius",
  "field.outer": "Outer radius",
  "field.inner": "Inner radius",
  "field.slit": "Slit",
  "field.bridge": "Bridge",
  "field.spacing": "Spacing",
  "field.teeth": "Teeth",
  "field.module": "Module",
  "field.bore": "Bore",
  "field.material": "Material",
  "field.slots": "Slots",
  "field.slotStep": "Step",
  "field.slotDepth": "Slot depth",
  "field.boardLength": "Board length",
  "field.boardBreadth": "Board width",
  "field.tails": "Tails",
  "field.tailDepth": "Tail depth",
  "field.tailAngle": "Tail angle",
  "field.cupTop": "⌀ top",
  "field.cupBottom": "⌀ bottom",
  "field.cupHandle": "Handle",
  "field.screw": "Screw",
  "field.screwLength": "Screw length",
  "field.nut": "Nut",
  "field.nutThickness": "Nut thickness",
  "field.nutAt": "Nut at",
  "field.tagLength": "Length",
  "field.tagBreadth": "Width",
  "field.tagCorner": "Corners",
  "field.hole": "Hole",
  "field.diameter": "Diameter",
  "field.scallops": "Scallops",
  "field.slotLength": "Length",
  "field.slotWidth": "Width",
  "field.columns": "Columns",
  "field.rows": "Rows",
  "field.knob": "Knob size (%)",
  "field.seed": "Variant",
  "field.frame": "Frame",
  "kind.polygon": "Polygon",
  "kind.star": "Star",
  "field.tabs": "Tabs",
  "field.tabWidth": "Tab width",
  "refused.tabs": "Tabs are 1 to 100, 0 for none, each more than 0 mm wide.",
  "inspector.outlineStroke": "Outline stroke",
  "kind.hinge": "Living hinge",
  "kind.puzzle": "Jigsaw puzzle",
  "kind.gear": "Gear",
  "kind.comb": "Kerf comb",
  "kind.dovetail": "Dovetail joint",
  "kind.tslot": "T-slot",
  "kind.tag": "Tag",
  "kind.coaster": "Coaster",
  "kind.slot": "Slot",
  "raster.none": "Original",
  "raster.grey": "Grey",
  "raster.threshold": "Threshold",
  "raster.floyd-steinberg": "Floyd–Steinberg",
  "raster.atkinson": "Atkinson",
  "raster.jarvis": "Jarvis",
  "raster.stucki": "Stucki",
  "raster.ordered": "Ordered",
  "raster.halftone": "Halftone",
  "raster.compare": "Compare…",
  "adjust.title": "Adjust",
  "adjust.reset": "Reset",
  "field.cell": "Dot spacing",
  "compare.title": "Compare Raster Methods",
  "compare.hint":
    "{name} as it engraves at {lines} lines/mm on {material}. A click on a method takes it.",
  "compare.hintPlain":
    "{name} as it engraves at {lines} lines/mm. A click on a method takes it.",
  "compare.part":
    "The picture is large: its middle {width} × {height} mm is compared.",
  "compare.views": "View",
  "compare.fit": "Whole",
  "compare.real": "Actual Size",
  "compare.zoom": "Zoom",
  "compare.working": "{done} of {all} ready",
  "compare.ready": "All {all} ready",
  "compare.chosen": "Chosen",
  "compare.unreadable": "Promptline can't read this picture.",
  "compare.done": "Done",
  "compare.pan": "Drag a method to look at another part.",
  "field.letterSpacing": "Letter spacing",
  "field.lineHeight": "Line height",
  "field.arc": "Arc radius",
  "bend.title": "Bend",
  "bend.down": "Down",
  "bend.angle": "Angle",
  "bend.hint": "Right bends up, left bends down; in the middle it is straight",
  "bend.radius": "Radius",
  "refused.bend": "The radius of a bent text is a length above 0 mm.",
  "along.pick": "Along a curve",
  "along.pickHint":
    "Then click a path, a rectangle or a circle, which the text runs along and follows",
  "along.label": "Runs along {name}",
  "along.release": "Let go of the curve",
  "along.at": "Middle at",
  "along.offset": "Above it",
  "along.flip": "Flip",
  "helper.toggle": "Helper",
  "helper.hint": "Not exported, cut or checked",
  "reserve.toggle": "Keep area free",
  "reserve.hint":
    "A helper that is never lasered: the check and the nesting keep parts off it, such as where a clamp holds the material",
  "arcFrom.pick": "Take a radius",
  "arcFrom.pickHint":
    "Then click a circle, an ellipse or a curved path, whose radius the text bends by where it is",
  "arcFrom.label": "Radius of {name}",
  "arcFrom.release": "Keep the radius as it is",
  "arcFrom.offset": "Distance",
  "refused.arcFrom":
    "The radius plus the distance is more than 0 mm, the distance at most 1000 mm.",
  "refused.along":
    "The middle takes 0 to 100 %, the distance above the curve at most 1000 mm.",
  "textAlign.title": "Lines",
  "boolean.title": "Combine",
  "textAlign.left": "Left",
  "textAlign.center": "Centre",
  "textAlign.right": "Right",
  "refused.lineHeight":
    "The line height takes a number of more than 0, such as 1.2.",
  "raster.invert": "Invert",
  "raster.levels": "Auto Levels",
  "raster.optimize": "Optimise for Engraving",
  "field.sharpen": "Sharpen",
  "field.linesPerMm": "Lines/mm",
  "field.threshold": "Threshold",
  "field.brightness": "Brightness",
  "field.contrast": "Contrast",
  "field.gamma": "Gamma",
  "refused.raster":
    "Brightness and contrast take -100 to 100, gamma 0.1 to 10, sharpen 0 to 3, the threshold 0 to 255, the lines per mm 1 to 50 and the dot spacing 0.2 to 5 mm.",
  "kind.box": "Box with finger joints",
  "field.boxWidth": "Width",
  "field.depth": "Depth",
  "field.boxHeight": "Height",
  "field.thickness": "Thickness",
  "field.finger": "Finger",
  "field.kerf": "Kerf",
  "kind.topper": "Cake topper",
  "field.topperText": "Name",
  "field.topperHeight": "Height",
  "field.stakes": "Stakes",
  "field.stakeLength": "Length",
  "field.stakeWidth": "Width",
  "field.point": "Point",
  "inspector.topperBar": "Bar under the letters",
  "inspector.hinged": "Lid on a hinge",
  "inspector.mechanismEdit": "Change its numbers…",
  "refused.topper":
    "A cake topper takes a name on one line, 1 or 2 stakes, a height and stakes of more than 0 mm, and a point shorter than the stakes.",
  "inspector.letters": "Letters",
  "field.lettersWidth": "Width",
  "inspector.lettersStencil": "Bridges",
  "inspector.lettersWeld": "Join",
  "inspector.lettersBar": "Bar",
  "letters.none": "None of the letters has an island to hold",
  "letters.noWeld": "The letters can't be joined",
  "inspector.lid": "Lid",
  "inspector.outer": "Outside sizes",
  "refused.box":
    "The box takes sizes larger than its material, a thickness of more than 0 mm, fingers at least as wide as that, and a kerf of 0 mm or more.",
  "field.foldLength": "Length",
  "field.foldWidth": "Width",
  "field.foldHeight": "Height",
  "field.board": "Board",
  "field.glueFlap": "Glue flap",
  "field.cardWidth": "Card width",
  "field.cardHeight": "Card height",
  "refused.folding":
    "The sizes take mm above 0; the board less than a quarter of the length and of the width, the glue flap at most the width.",
  "inspector.repeat": "Repeat",
  "inspector.nest": "Nest on the artboard",
  "inspector.nestTurn": "Turn parts",
  "field.nest.gap": "Gap",
  "field.nest.margin": "Margin",
  "hint.nest.gap":
    "The space between the parts in mm, 0 to 100; the check warns of parts to cut nearer than 1 mm",
  "hint.nest.margin": "The space to the edges of the artboard in mm, 0 to 100",
  "inspector.nestLeast":
    "The parts lie {gap} mm apart at least: the laser burns {kerf} mm away beside each.",
  "inspector.fitText": "Fit text",
  "inspector.fitTextLines": "Wrap",
  "fitText.none": "The text doesn't fit into the shape at any size",
  "inspector.alignTitle": "Align and distribute",
  "inspector.alignTitleOne": "Align on the artboard",
  "inspector.alignTitleTwo": "Align",
  "link.title": "Link",
  "hint.machine":
    "Make the artboard the working area of the {name}: {width} × {height} mm, which the export and the check go by",
  "hint.plateMachine":
    "Make plate {at} on the {name}: {width} × {height} mm, which its check, its processes and its file for xTool Studio go by",
  "hint.plateLikeFirst": "Make plate {at} on the machine of plate 1 again",
  "hint.twoSided":
    "Puts a plate for the back after plate {at}: draw the back there onto its parts, which it shows turned over. The first job engraves the front, then you turn the blank over and the second engraves the back and cuts the parts out",
  "hint.turnSideways":
    "The blank turns over about its upright middle line: left becomes right",
  "hint.turnUpsideDown":
    "The blank turns over about its level middle line: top becomes bottom",
  "hint.alignJig":
    "The first job cuts the blank out of the sheet last; the sheet stays where it lies and holds the blank turned over in its hole",
  "hint.alignFrame":
    "The first job scores four corners round the blank onto what it lies on, which the blank goes back into turned over",
  "hint.oneSide":
    "Plate {at} is engraved on one side again; the plate of its back goes where it is empty",
  "hint.removeMachine":
    "Delete this machine of yours; the artboard keeps its size",
  "hint.saveMachine":
    "Keep this size as a machine of your own, beside those of xTool, with its finest detail and lines per mm",
  "hint.swap": "Swap width and height: portrait or landscape",
  "hint.fit":
    "Shrink or grow the artboard to the drawing, with {margin} mm around it",
  "hint.rasterNone": "Engrave the picture as it is, in greys",
  "hint.rasterGrey": "Engrave in shades of grey, by the power of the laser",
  "hint.rasterThreshold":
    "Only black and white: everything darker than the threshold burns",
  "hint.rasterFloyd": "Dots spread finely, for photos: the smoothest result",
  "hint.rasterAtkinson":
    "Dots with more contrast, for drawings and bright pictures",
  "hint.rasterJarvis":
    "Dots spread over two rows (Jarvis, Judice and Ninke): calm in even greys",
  "hint.rasterStucki":
    "Dots spread over two rows (Stucki): calm and a little sharper",
  "hint.rasterOrdered": "Dots in a regular pattern, like a newspaper print",
  "hint.rasterHalftone":
    "Round dots on a slanted screen that grow with the dark, as in print",
  "hint.rasterCompare":
    "Show the picture in each method side by side, as it engraves; a click takes one",
  "hint.rasterReset":
    "Brightness, contrast, gamma and sharpen back to where they change nothing",
  "hint.rasterInvert":
    "Swap light and dark, e.g. for dark materials such as slate",
  "hint.rasterLevels":
    "Stretch the greys so that the darkest is black and the lightest is white",
  "hint.rasterOptimize":
    "Set what suits most photos at once: levels, contrast, sharper and Floyd–Steinberg",
  "hint.trace":
    "Turn the dark shapes of the picture into paths that the laser can cut or score",
  "hint.traceColors": "Turn each colour of the picture into its own drawing",
  "hint.crop": "Cut the picture to a part: drag over it to frame it",
  "hint.removeBackground":
    "Cut the subject of the picture out and make the rest clear, here on the computer: a plain background from the edges inwards, any other with ISNet",
  "hint.nest":
    "Nest the selected parts by their shapes, interlocked, so that as little material as possible is wasted; what lies on a part, such as its holes and its text, goes with it",
  "hint.nestTurn":
    "Let the parts turn by the degree, so that they lie as tightly as they can; without it they turn only half round, which keeps the grain of wood",
  "hint.fitText":
    "Make the text as large as it fits into the shape, 2 mm from its edge, in its middle",
  "hint.fitTextLines":
    "Let the words break into up to 3 lines where that makes them larger",
  "hint.lettersStencil":
    "Hold the islands of the letters, such as the middle of an O, by bridges of this width, as a stencil needs them",
  "hint.lettersWeld":
    "Join the letters into one piece: united where they touch, by connectors of this width where they don't",
  "hint.lettersBar": "Join them along a bar on the line they stand on as well",
  "hint.topperBar": "Join the letters along a bar on the line they stand on",
  "hint.outlineStroke":
    "Turn the line into a shape of its width, so that the laser cuts its outline",
  "hint.lettering":
    "Another name in the same look, drawn as a picture and made into the outline",
  "hint.names":
    "Each name of a list drawn into this design, and laid onto the plates",
  "hint.code":
    "Change what the code says, its kind, its size or its options; a double click opens it too",
  "hint.boxLid": "Add a lid as a seventh panel",
  "hint.boxOuter": "The sizes are the outside of the box, not its inside",
  "hint.boxHinged":
    "The lid without fingers, to open on a pin hinge, which Assemble in 3D puts on the back",
  "hint.mechanismEdit":
    "Opens its sheet with its numbers; Make draws its parts anew where they are",
  "hint.repeatGrid": "Repeat the selection in rows and columns",
  "hint.repeatCircle": "Repeat the selection around a centre",
  "hint.contourOut":
    "Draw a line at this distance outside the shape, e.g. for a sticker border",
  "hint.contourIn": "Draw a line at this distance inside the shape",
  "hint.contourHoles":
    "Also cut around the holes of what the picture shows, such as the inside of an a; specks under 1 mm² are left out",
  "hint.parameterAdd":
    "Add a named value, such as the thickness, that sizes and formulas can use",
  "layers.processHint":
    "What the laser does with this layer: engrave, score or cut",
  "layers.materialHint":
    "The material that you laser: it sets the power and speed of each layer",
  "start.blankHint": "An empty artboard, without the chat",
  "start.sampleHint": "A finished project to look around in",
  "pick.cancel": "Cancel",
  "inspector.nestLeft":
    "{count} {count:part|parts} didn't fit onto the artboard and {count:stays where it is|stay where they are}.",
  "inspector.nestKept":
    "{count} {count:part stays on its plate|parts stay on their plate} of two sides, as the back is engraved onto {count:it|them} there.",
  "inspector.grid": "As a grid",
  "inspector.circle": "In a circle",
  "field.repeat.columns": "Columns",
  "field.repeat.rows": "Rows",
  "field.repeat.gap": "Gap",
  "field.repeat.count": "Count",
  "field.repeat.radius": "Radius",
  "refused.machineName": "A machine has a name of 1 to 60 characters.",
  "refused.machineNumber": "Takes a number from {low} to {high}.",
  "refused.repeat":
    "A repeat takes whole numbers of 1 or more that make at least one copy, a gap in mm and a radius of more than 0 mm.",
  "align.left": "Align left edges",
  "align.center": "Align centres",
  "align.right": "Align right edges",
  "align.top": "Align top edges",
  "align.middle": "Align middles",
  "align.bottom": "Align bottom edges",
  "align.horizontal": "Distribute horizontally",
  "align.vertical": "Distribute vertically",
  "refused.shape":
    "The shape takes 3 to 360 corners and radii of more than 0 mm; a hinge lengths of more than 0 mm, its bridges shorter than its slits.",
  "parameters.title": "Parameters",
  "parameters.hint":
    "Fields of numbers take formulas of them, such as =width/2 - kerf: typing = or a name lists them. A change of a parameter changes every field that names it.",
  "parameters.name": "Name",
  "parameters.rename": "Name of {name}",
  "parameters.renameHint":
    "Another name here changes every formula that has it.",
  "parameters.expression": "Value or formula",
  "inspector.keepRatio": "Keep the proportions",
  "refused.gone": "The object is gone.",
  "refused.locked":
    "{name} is locked or lies on a locked layer: unlock it first.",
  "refused.noOutline": "None of the objects has an outline to cut.",
  "refused.plates":
    "{count} more plates are too many: a drawing has at most {most}.",
  "refused.presets":
    "A process of a material keeps at most {most} presets: delete one first.",
  "refused.stretchFlat":
    "The path is flattened to a line, so it has no length to stretch.",
  "refused.stretchNothing":
    "No line of the path crosses the cut at {at} mm, so nothing stretches there.",
  "refused.stretchCurve":
    "A curve crosses the cut at {at} mm, which only straight lines may: cut where straight lines run, such as along a stake.",
  "refused.stretchFold":
    "The straight lines at {at} mm run {room} mm without a corner, so the path gets shorter there by less than that.",
  "refused.stretchNone":
    "{name} has no place that only straight lines cross, so it can't stretch that way.",
  "refused.living":
    "These numbers make no hinge: the part is too narrow across the bend for slits in material this thick, or the bend is too tight.",
  "refused.livingEdge":
    "The bend takes {flex} mm, but {name} is only {length} mm long there: bend it less or round a smaller radius.",
  "refused.stickerContour":
    "The sticker needs a closed contour to cut: make a sticker of the design first, or select its contour with it.",
  "refused.sheetLarge":
    "The sheet of {width} × {height} mm is larger than the artboard.",
  "refused.stickerLarge":
    "The sticker is larger than the sheet within its edges.",
  "refused.peelBorder":
    "The peel border of the sticker can't be computed: take a tab, or no peel help.",
  "refused.vinylPicture":
    "{name} is a picture, which can't be cut from vinyl: trace it in colours first.",
  "refused.vinylVariant":
    "Take a variant first: each colour goes on a plate of its own, where the variants lie now.",
  "refused.ironNone":
    "No layer cuts anything to iron on: cut the design in vinyl first with Iron-on vinyl switched on, or choose at a layer that cuts what it is ironed on as.",
  "refused.ironWide":
    "The design is {width} mm wide, more than {share} % of the {garment} mm of the garment: make it smaller, or place it on the chest or the back.",
  "refused.ironNotch":
    "Piece {number} of {name} is printed and fits its window more than one way round, and its cut leaves no {margin} mm around the print for a notch: cut it at least 2 mm outside the print.",
  "refused.ironOver":
    "Piece {number} of {name} comes over {edge} or the notch of the crease: place the design further from it.",
  "refused.ironLarge":
    "The template is {width} × {height} mm, larger than the {areaWidth} × {areaHeight} mm that the X1 cuts: make the design smaller, or bring it nearer {edge}.",
  "refused.ironLargeC1":
    "The template is {width} × {height} mm, larger than the {areaWidth} × {areaHeight} mm that the C1 cuts: make the design smaller, bring it nearer {edge}, or take a template of plywood from the X1.",
  "ironTemplate.edge.neck": "the collar",
  "ironTemplate.edge.brim": "the brim",
  "ironTemplate.edge.straight": "the edge",
  "ironTemplate.refused": "{field}: a number from {least} to {most} mm.",
  "refused.repeatMany": "A repeat makes at most {most} objects.",
  "refused.spread": "The count is a whole number from 2 to {most}.",
  "parameters.none":
    "No parameters yet: add one below the artboard, with nothing selected.",
  "parameters.add": "Add",
  "parameters.remove": "Remove {name}",
  "refused.formulaOne": "A formula is for one object: select just one.",
  "formula.empty": "The formula is empty.",
  "formula.comma":
    "A comma only writes a decimal number: part values with a semicolon, such as max(10; 5).",
  "formula.unknownSign": "The formula has a sign it doesn't know: {sign}",
  "formula.endsBeforeValue":
    "The formula ends where it needs a number or a name.",
  "formula.endsBefore": "The formula ends where it needs {sign}.",
  "formula.needsValue":
    "The formula has {found} where it needs a number or a name.",
  "formula.needs": "The formula has {found} where it needs {sign}.",
  "formula.goesOn": "The formula has {found} where it should end.",
  "formula.noParameter": "The document has no parameter {name}.",
  "formula.dividesByZero": "The formula divides by 0.",
  "formula.noFunction": "The formula has no function {name}.",
  "formula.takes": "{name} takes {count} {count:value|values}.",
  "formula.takesMore":
    "{name} takes two values or more, parted with a semicolon: {name}(10; 5).",
  "formula.notFinite": "The formula has no finite value.",
  "formula.loop": "The parameters refer to each other in a loop: {chain}.",
  "formula.nameTaken": "There is a parameter {name} already.",
  "formula.nameIsNumber":
    "{name} is a number of its own in formulas. Take another name.",
  "formula.name":
    "A name of a parameter is letters, digits and underscores, a letter first: {name}",
  "formula.shapeRefuses": "The shape takes no {key} of {value}.",
  "formula.noShape": "{name} makes no shape of {numbers}.",
  "formula.noWidth": "{name} would be {value} mm wide; a width is more than 0.",
  "formula.noHeight":
    "{name} would be {value} mm high; a height is more than 0.",
  "formula.noRadius":
    "{name} would have corners of {value} mm; a radius is 0 or more.",
  "refused.formulaSize":
    "A formula of the size takes a rectangle, an ellipse or a picture.",
  "refused.formulaCorners": "A formula of the corner radius takes a rectangle.",
  "textTool.default": "Text",
  "field.text": "Text",
  "field.fontSize": "Size",
  "field.capHeight": "Cap height",
  "refused.text": "The text needs a letter that draws.",
  "inspector.point": "Point",
  "constraints.side": "Side to the next point",
  "constraints.horizontal": "Horizontal",
  "constraints.vertical": "Vertical",
  "constraints.length": "Length",
  "constraints.keep": "Keep",
  "constraints.keepLength": "Keep the length",
  "constraints.keepAngle": "Keep the angle",
  "constraints.loading": "The solver of the constraints is still loading.",
  "constraints.freedom": "Degrees of freedom left, beside its place: {count}",
  "constraints.determined": "Fully determined, but for its place",
  "constraints.freedomPlaced": "Degrees of freedom left: {count}",
  "constraints.determinedPlaced": "Fully determined",
  "constraints.list": "Constraints",
  "follow.label": "Follows side {side} of {path} at {share} %",
  "follow.labelOffset":
    "Follows side {side} of {path} at {share} %, {offset} mm across",
  "follow.pick": "Follow a side",
  "follow.pickHint":
    "Then click a side of a path, a rectangle or a circle, which the object keeps its centre on",
  "follow.release": "Let go of the side",
  "centre.label": "Centred on {name}",
  "centre.labelOffset": "Centred on {name}, {dx} mm right, {dy} mm down",
  "centre.pick": "Centre on an object",
  "centre.pickHint":
    "Then click the object whose centre this one keeps its centre on",
  "centre.release": "Let go of the centre",
  "centre.mark": "Centre",
  "follow.at": "Position",
  "follow.offset": "Distance",
  "follow.turn": "Turn",
  "follow.count": "Count",
  "follow.spread": "Spread along the side",
  "follow.spreadHint":
    "Copies of the object, evenly along its side with it, each following the side",
  "follow.turnFree": "own",
  "follow.turnHint":
    "The angle to the side, which the object keeps when the side turns; empty keeps its own angle",
  "refused.follow":
    "Along takes 0 to 100 %, across at most 1000 mm either way, the turn at most 360°.",
  "constraints.remove": "Remove: {what}",
  "constraints.item.horizontal": "Side {side}: horizontal",
  "constraints.item.vertical": "Side {side}: vertical",
  "constraints.item.length": "Side {side}: {length} mm long",
  "constraints.item.parallel": "Side {side}: parallel to side {other}",
  "constraints.item.perpendicular":
    "Side {side}: perpendicular to side {other}",
  "constraints.item.equal": "Side {side}: as long as side {other}",
  "constraints.item.angle": "Side {side}: {angle}° to side {other}",
  "constraints.item.pin": "Point {point}: pinned",
  "constraints.item.pinOn": "Point {point}: pinned on {name}",
  "constraints.item.coincident": "Point {point}: on point {other}",
  "constraints.item.distance": "Point {point}: {length} mm from point {other}",
  "constraints.item.symmetric":
    "Point {point}: mirrored to point {other} about side {axis}",
  "constraints.item.tangent": "Point {point}: curves tangent",
  "constraints.pinOn": "Pin on …",
  "constraints.pinOnHint":
    "Pins the point on a point of another object: a corner, a point of a path or the middle of an ellipse. It follows that object wherever it goes.",
  "constraints.coincident": "On a point",
  "constraints.distance": "Distance",
  "constraints.keepDistance": "Keep the distance",
  "constraints.symmetric": "Symmetric",
  "constraints.tangent": "Tangent",
  "constraints.tangentHint":
    "Keeps the curves that meet at the point in one line, without a kink.",
  "constraints.pickPoint": "Click the other point of the path.",
  "constraints.pickAxis":
    "Click the point that starts the side to mirror about.",
  "constraints.pickObject":
    "Click a point of another object: a corner, a point of a path or the middle of an ellipse.",
  "constraints.noObjectPoint": "No point of another object is there.",
  "constraints.point": "This point",
  "constraints.pin": "Pin",
  "constraints.pinHint":
    "Holds the point where it is; the other points move around it to keep every constraint.",
  "constraints.parallel": "Parallel",
  "constraints.perpendicular": "Perpendicular",
  "constraints.equal": "Equal length",
  "constraints.angle": "Angle",
  "constraints.pick": "Click the point that starts the other side.",
  "field.pointX": "X",
  "field.pointY": "Y",
  "menu.group": "Group",
  "menu.ungroup": "Ungroup",
  "groups.base": "Group",
  "tree.rename":
    "Double-click to rename; the name is an alias that the chat knows too",
  "tree.refer": "Add {name} to the chat as a reference",
  "tree.taken": "The name {name} belongs to another object or group already.",
  "tree.fold": "Fold the group",
  "tree.unfold": "Unfold the group",
  "menu.union": "Unite",
  "menu.subtract": "Subtract",
  "menu.intersect": "Intersect",
  "menu.exclude": "Exclude",
  "inspector.contour": "Offset",
  "inspector.spacing": "Gap",
  "inspector.space.horizontal": "Side by side, the gap apart",
  "inspector.space.vertical": "One under another, the gap apart",
  "inspector.round": "Round corners",
  "inspector.roundAct": "Round",
  "inspector.outside": "Outside",
  "inspector.inside": "Inside",
  "inspector.contourHoles": "Inside too",
  "inspector.contourOf": "{name} contour",
  "inspector.trace": "Trace",
  "inspector.generated": "Generated by {provider}: “{prompt}”",
  "inspector.generatedModel":
    "Generated by {provider} with {model}: “{prompt}”",
  "provider.chatgpt": "ChatGPT via Codex",
  "provider.openai": "the OpenAI API",
  "provider.google": "the Gemini API of Google",
  "provider.openrouter": "OpenRouter",
  "inspector.generatedCost": "{said} It cost {cost}.",
  "inspector.vectorize": "Vectorize for the Laser…",
  "hint.vectorize":
    "Turn the picture into smooth vector lines to cut, engrave or score; the AI can prepare it first",
  "inspector.layered": "Layered Picture…",
  "hint.layered":
    "Makes the picture into sheets of plywood to cut and stack, its dark parts deep and its light ones high.",
  "layered.title": "Layered Picture",
  "layered.hint":
    "The picture as sheets of plywood to cut and stack: the lowest a full plate, each higher one cutting away more of what is dark. Each sheet but the top one has its number engraved in a corner of its frame.",
  "layered.count": "Layers",
  "layered.mode": "Layers from",
  "layered.modeLevels": "Brightness levels",
  "layered.modeTones": "The picture's tones",
  "layered.frame": "Frame (mm)",
  "layered.preview": "The sheets stacked",
  "layered.make": "Make Sheets",
  "layered.oneTone": "The picture has one tone only: it makes no layers.",
  "layered.refusedFrame": "The frame is {narrowest} to {widest} mm wide.",
  "layered.sheet": "Layer {number}",
  "menu.inlay": "Make Inlay…",
  "menu.split": "Split into Pieces…",
  "inspector.inlay": "Inlay…",
  "hint.inlay":
    "Cuts the shapes as pockets out of the base plate, and as inserts of a second material that fill them.",
  "inlay.title": "Make Inlay",
  "inlay.hint":
    "Each shape becomes a pocket in the base plate and an insert of the second material that fills it. The kerf of each material is made up for, so that both come out at the size of the shape; the inserts go onto a plate of their own.",
  "inlay.base": "Base plate",
  "inlay.baseKerf": "Kerf of the base",
  "inlay.insert": "Insert",
  "inlay.insertKerf": "Kerf of the insert",
  "inlay.fit": "Fit",
  "inlay.tight": "Tight",
  "inlay.loose": "Loose",
  "inlay.fitExact": "Exact",
  "inlay.fitTight": "{mm} mm tight",
  "inlay.fitLoose": "{mm} mm loose",
  "inlay.corners":
    "Sharp corners: {count}. The laser rounds them in the pockets, so the inserts would stick out by up to {depth} mm.",
  "inlay.round": "Round sharp corners",
  "inlay.numbers": "Engrave numbers",
  "inlay.summary":
    "Pockets in {base}: {count}. The inserts of {insert} go onto plate {plate}.",
  "inlay.skipped": "Too thin for a pocket, so it stays as it is: {names}.",
  "inlay.make": "Make Inlay",
  "inlay.layerBase": "Base plate",
  "inlay.layerInsert": "Insert",
  "inlay.layerBaseNumbers": "Base plate · numbers",
  "inlay.layerInsertNumbers": "Insert · numbers",
  "inlay.pocket": "Pocket {number}",
  "inlay.insertPart": "Insert {number}",
  "inlay.refused.shapes":
    "Select a shape to make an inlay of: a rectangle, an ellipse, a closed path or a text.",
  "inlay.refused.variants": "The drawing has variants: pick one first.",
  "inlay.refused.plates":
    "The drawing takes the most plates already, so the inserts have none.",
  "inlay.refused.thin":
    "Nothing is left of the shapes once the kerf is made up for.",
  "inlay.refused.kerf": "Each kerf is 0 to {most} mm.",
  "inlay.refused.material": "Choose materials that the laser cuts.",
  "vectorize.title": "Vectorize for the Laser",
  "vectorize.hint":
    "The dark shapes of the picture become smooth curves on a layer that engraves them, or their middle lines on a layer that scores. In colours, each colour becomes a drawing of its own.",
  "vectorize.mode": "Result",
  "vectorize.modeOutline": "Outlines (engrave, cut)",
  "vectorize.modeCenterline": "Middle lines (score)",
  "vectorize.modeColors": "In colours (vinyl, layers)",
  "vectorize.colors": "Colours",
  "vectorize.colorsHint":
    "At most so many colours, the paper among them, which stays out; the soft edges between two go to them",
  "vectorize.colorsMade": "{count} {count:colour|colours} besides the paper.",
  "vectorize.swatches": "The colours of the drawings",
  "vectorize.prepare": "Prepare with AI",
  "vectorize.prepareNone": "No, as it is",
  "vectorize.prepareLineArt": "As a line drawing",
  "vectorize.prepareSilhouette": "As a silhouette",
  "vectorize.prepareHint":
    "The window makes a silhouette itself with ISNet and a line drawing with a model of line drawings, both here on the computer; the assistant of the chat makes them with the picture model only where those can't",
  "vectorize.work": "For",
  "vectorize.workEngrave": "Engraving the area",
  "vectorize.workCut": "Cutting along the outline",
  "vectorize.what": "Trace",
  "vectorize.whatDark": "What is dark",
  "vectorize.whatShape": "The whole shape",
  "vectorize.whatHint":
    "Automatic traces what is dark of line art, and the whole shape of a sign or a silhouette on a clear or plain background, light wood too.",
  "vectorize.exact": "Circles and lines exact",
  "vectorize.exactHint":
    "A ring that the picture drew oval becomes a true circle, the edges of a bar straight lines. Letters keep their curves.",
  "vectorize.smoothness": "Smoothness",
  "vectorize.fine": "Fine",
  "vectorize.medium": "Medium",
  "vectorize.strong": "Strong",
  "vectorize.threshold": "Dark below",
  "vectorize.thresholdHint":
    "The grey from 0 (black) to 255 (white) under which a pixel counts as dark",
  "vectorize.automatic": "Automatic",
  "vectorize.automaticHint":
    "Halfway between the ink and the paper of this picture, also for a faint pencil or a photo of a sheet",
  "vectorize.speck": "Leave out specks up to (mm²)",
  "vectorize.speckHint":
    "Shapes and holes smaller than this stay out, such as the grain of a scan",
  "vectorize.preview": "The drawing over the picture",
  "vectorize.previewing": "Drawing…",
  "vectorize.noPreview":
    "With AI, the picture is prepared first, so the drawing shows once it is made.",
  "vectorize.size":
    "{shapes} {shapes:shape|shapes}, {points} {points:point|points}.",
  "vectorize.manyShapes":
    "That is a lot for the laser: leave out more specks, smooth more, or engrave the picture as it is.",
  "vectorize.keep": "Keep the picture",
  "vectorize.svg": "Also save as SVG file",
  "vectorize.make": "Vectorize",
  "vectorize.nothing":
    "Nothing in the picture is dark enough to vectorize; try a higher value.",
  "vectorize.refusedThreshold": "The value is 1 to 254.",
  "vectorize.refusedSpeck": "Specks are 0 to {most} mm² large.",
  "vectorize.of": "Vector of {name}",
  "vectorize.layerEngrave": "Vector engraving",
  "vectorize.layerCut": "Cut",
  "vectorize.layerScore": "Lines",
  "vectorize.ask":
    "Prepare the picture {name} {how} with the picture model, then vectorize it for the laser with vectorize_picture: {options}.",
  "vectorize.howLineArt": "as a clean black line drawing on white",
  "vectorize.howSilhouette": "as a solid black silhouette on white",
  "inspector.crop": "Crop",
  "inspector.removeBackground": "Remove Background",
  "inspector.removeBackgroundNothing":
    "Nothing of the picture was cut out: it couldn't be read, or ISNet found no subject in it.",
  "inspector.tracedOf": "{name} traced",
  "inspector.traceNothing": "Nothing in the picture is dark enough to trace.",
  "inspector.traceColors": "Trace in colours",
  "inspector.traceColorsNothing":
    "Nothing in the picture shows but white paper to trace.",
  "field.offset": "Distance",
  "menu.selectAll": "Select All",
  "menu.selectSameColor": "Select Same Colours",
  "menu.selectSameProcess": "Select Same Process",
  "menu.zoomFit": "Fit the Artboard",
  "menu.zoomSelection": "Zoom to Selection",
  "menu.zoomActual": "Actual Size",
  "menu.grid": "Show the Grid",
  "menu.photoView": "Show the Photo/Scan",
  "menu.foundView": "Show the Material Detection",
  "menu.removePhoto": "Remove the Photo/Scan",
  "menu.snap": "Snap to the Grid",
  "menu.clearGuides": "Clear the Guides",
  "menu.outlineView": "Outline View",
  "menu.materialView": "Material Preview",
  "menu.liveView": "Live Video of the X1",
  "menu.savePreview": "Save the Material Preview…",
  "menu.keepHolders": "Keep Holders Free",
  "menu.outlinePiece": "Outline as Path",
  "menu.outlinePieces": "All Outlines as Paths",
  "status.look": "Material preview",
  "look.file": "{name} – preview",
  // The menu File, the menu bar of macOS and the dialogs of the project.
  "file.new": "New",
  "file.open": "Open…",
  "file.sample": "Open the Sample Project",
  "file.openRecent": "Open Recent",
  "file.noRecent": "No Recent Projects",
  "file.clearRecent": "Clear Menu",
  "file.save": "Save",
  "file.saveAs": "Save As…",
  "file.earlier": "Earlier Versions",
  "file.noEarlier": "No Earlier Versions",
  "file.openEarlier": "Open Earlier Version",
  "file.earlierKept":
    "Promptline kept its version of {when}. It opens without a file, for you to save where you want.",
  "file.file": "File",
  "file.edit": "Edit",
  "file.view": "View",
  "file.settings": "Settings…",
  "file.shortcuts": "Keyboard Shortcuts",
  "file.quit": "Quit",
  "file.kind": "Promptline project",
  "file.openKind": "Promptline, xTool Studio and xTool Creative Space projects",
  "file.unsaved": "Do you want to save the changes to {name}?",
  "file.lost": "Your changes are lost if you don't save them.",
  "file.changedOutside":
    "{name} was changed elsewhere since you opened or saved it here.",
  "file.changedOutsideDetail":
    "Another computer, another program or another tab wrote the file, such as through a synced folder. If you save over it, those changes are lost.",
  "file.saveOver": "Save Over It",
  "file.saveButton": "Save",
  "file.dontSave": "Don't Save",
  "file.recoverTitle": "Restore the changes that weren't saved?",
  "file.recoverDetail":
    "Promptline closed with changes that weren't saved. It kept a copy, which it opens without a file, for you to save where you want.",
  "file.restore": "Restore",
  "file.dontRestore": "Discard",
  "file.notRestored": "Not all changes could be restored.",
  "file.notRestoredDetail":
    "Promptline kept the copy that it couldn't read whole as {file}.",
  "file.putAside": "Promptline couldn't read some of its own data.",
  "file.putAsideDetail":
    "It starts without what these files held, and kept them in its data under the names {files}.",
  "file.cancel": "Cancel",
  "file.ok": "OK",
  "leave.work": "Promptline is still at work. Stop it and close?",
  "leave.agent":
    "The agent works on your message. What it has drawn so far stays in the project.",
  "leave.pictures":
    "Pictures are still being made. What the provider was asked for already it may charge all the same.",
  "leave.device":
    "A device moves its head for Promptline. It finishes that and brings its head home first, which can take a minute or two.",
  "leave.closing": "Promptline closes in a moment",
  "leave.closingWhy": "The device brings its head home first.",
  "leave.stop": "Stop and Close",
  "file.notSaved": "{file} couldn't be saved.",
  "file.notOpened": "{file} couldn't be opened.",
  "file.broken":
    "The file is damaged or incomplete, such as after a copy that broke off. Try another copy of it.",
  "file.openRest": "Open What Is Left",
  "file.rest": "{count} of {all} objects can still be read.",
  "file.restAll":
    "All of its {count} {count:object|objects} can still be read.",
  "file.restGone": "Gone: {names}.",
  "file.restParts": "Also gone: {parts}.",
  "file.restHow": "They open as a new drawing, and the file stays as it is.",
  "file.restTitle": "{name} (rescued)",
  "file.rescuedLayer": "Rescued",
  "file.lost.layers": "settings of layers",
  "file.lost.relations": "ties between objects, such as their formulas",
  "file.lost.groups": "groups",
  "file.lost.parameters": "parameters",
  "file.lost.fonts": "fonts",
  "file.lost.bed": "the photo of the bed",
  "file.lost.assembly": "how the parts go together in 3D",
  "file.lost.artboard": "the size of the artboard",
  "file.lost.chat": "the chat",
  "file.noProject": "It is no project of Promptline.",
  "file.newer":
    "A newer Promptline saved it. Update Promptline on this computer to open it.",
  "file.tooLarge": "It has {size} MB, and Promptline reads up to {most} MB.",
  "file.leftBehind": "{file} is open, but not all of it came in.",
  "file.leftNewer":
    "Promptline {version} saved it, which is newer than the one on this computer and knows more. Update Promptline here before you go on.",
  "file.leftDamaged":
    "Parts of the file are damaged, such as after a copy that broke off: look over the drawing before you make it.",
  "file.leftChat": "Its chat couldn't be read.",
  "file.leftSave":
    "Save would take what is missing out of the file for good. Save As… keeps the file as it is.",
  "disk.full": "The disk is full. Free some space, or choose another place.",
  "disk.refused":
    "The system doesn't let Promptline at the file. Another program may have it open, or its folder may be protected.",
  "disk.readOnly": "The disk can only be read. Choose another place.",
  "disk.gone":
    "The file or its folder isn't there, or its disk isn't connected.",
  "disk.longName": "The name is too long for the system. Choose a shorter one.",
  "file.export": "Export…",
  "xtool.open": "Open in xTool Studio",
  "xtool.save": "Save xTool Files…",
  "chat.view": "View {number}: {title}",
  "chat.tempo": "Speed",
  "chat.tempoFactor": "{factor}×",
  "chat.play": "Play",
  "chat.pause": "Pause",
  "model3d.open": "Turn in 3D",
  "model3d.menu": "Turn the Model in 3D",
  "model3d.title": "3D model",
  "model3d.apart": "Apart",
  "model3d.reset": "Reset view",
  "model3d.views": "View from",
  "model3d.view.front": "Front",
  "model3d.view.side": "Side",
  "model3d.view.back": "Back",
  "model3d.view.top": "Top",
  "model3d.assemble": "Assemble by their joints",
  "assemble.look": "Assembling in 3D",
  "assemble.changed": "Not assembled",
  "assemble.changedDetail":
    "The drawing changed while its parts were put together: assemble them once more.",
  "assemble.none": "Nothing to assemble",
  "assemble.noneDetail":
    "Promptline assembles parts by their joints: the panels of a box with finger joints, a hinge, latch or lock beside it, and plates whose slots and tabs are as wide as the material is thick.",
  "model3d.close": "Close",
  "model3d.hint":
    "Drag or the arrow keys turn · the wheel, + and − zoom · a right drag moves",
  "model3d.hintTouch": "One finger turns · two fingers zoom and move",
  "model3d.empty":
    "Nothing to show yet: the laser cuts no part out of the design.",
  "model3d.flat": "Not assembled yet: the parts lie flat, as on their plates.",
  "model3d.thickness":
    "The material doesn't say how thick it is: shown {mm} mm thick.",
  "model3d.loading": "Loading the 3D model…",
  "model3d.failed": "The 3D view can't start: {reason}",
  "model3d.noWebgl": "this system gives it no WebGL to draw with.",
  "crystal.menu": "Show the Crystal in 3D",
  "crystal.title": "Crystal",
  "crystal.loading": "Making the points…",
  "crystal.failed": "The crystal can't be shown: {reason}",
  "crystal.none":
    "The artboard is no crystal yet: choose xTool X1 · inside crystal as the machine of the inspector, or tell the chat the size of your crystal.",
  "crystal.block": "Crystal {width} × {height} × {depth} mm",
  "crystal.content": "engraving {width} × {height} × {depth} mm",
  "crystal.empty": "nothing makes points yet",
  "crystal.points": "{count} points",
  "crystal.shown": "{count} points, {shown} of them shown",
  "crystal.outside":
    "Up to {count} {count:point|points} lay too close to a face of the glass and {count:is|are} left out.",
  "crystal.full":
    "More points than xTool Studio takes in one file: raise the pitch in the inspector.",
  "crystal.thick":
    "Thicker than 50 mm: the X1 engraves it only within 60 mm of the right edge of its bed.",
  "crystal.hint":
    "Drag to turn it freely, also over its top; right drag moves it, the wheel zooms, a double click or a view brings it back, the arrow keys turn it by 15°.",
  "crystal.view.angle": "Angle",
  "crystal.view.front": "Front",
  "crystal.view.side": "Side",
  "crystal.view.top": "Top",
  "crystal.view.back": "Back",
  "crystal.export": "Export for xTool Studio…",
  "crystal.exported":
    "Saved {name}. In xTool Studio, import it with Keep size.",
  "inspector.crystal": "Crystal",
  "refused.crystal":
    "That doesn't fit the crystal: its depth from 5 to 300 mm, its margin from 0.5 to 20 mm and less than half of each side, its pitch from 0.02 to 1 mm and its layer from 0.02 to 2 mm.",
  "refused.crystalLook": "Give a number from {least} to {most}.",
  "field.crystalDepth": "Depth",
  "inspector.crystalShape": "Shape",
  "inspector.crystalShape.block": "Cuboid",
  "inspector.crystalShape.heart": "Heart",
  "field.crystalMargin": "Margin",
  "field.crystalPitch": "Pitch",
  "field.crystalLayer": "Layer",
  "inspector.crystalShow": "Show in 3D",
  "inspector.crystalModel3d": "Make a 3D model",
  "inspector.inCrystal": "In the crystal",
  "inspector.crystalForm": "Form",
  "inspector.crystalForm.flat": "Flat",
  "inspector.crystalForm.extrude": "Extruded",
  "inspector.crystalForm.relief": "Relief",
  "inspector.crystalForm.solid": "Body",
  "field.crystalZ": "Depth of middle",
  "field.crystalReach": "Thickness",
  "inspector.crystalFill": "Fill",
  "inspector.crystalFill.shell": "Surface",
  "inspector.crystalFill.volume": "Volume",
  "field.crystalDensity": "Density",
  "field.crystalLayers": "Layers",
  "field.partThickness": "Thickness in 3D",
  "field.partThickness.material": "As material",
  "field.partThickness.several": "Several",
  "refused.partThickness":
    "A part is more than 0 and at most {most} mm thick. Left empty, it is as thick as the material.",
  "inspector.crystalInvert": "Invert",
  "setup.machine.x1-crystal": "laser, inside a crystal",
  "machine.x1-crystal": "xTool X1 · inside crystal",
  // The X1 round a cup, on its rotary attachment RA3.
  "setup.machine.x1-rotary": "laser, round a cup",
  "machine.x1-rotary": "xTool X1 · rotary",
  "inspector.rotary": "Rotary attachment RA3",
  "inspector.cupNarrowerRolled": " · {narrow} % narrower at its narrow end",
  "inspector.cupHint":
    "The artboard is the surface of the cup unrolled, its middle on the front. Its left and its right edge meet on the back, or at the handle: a design all round the cup ends at both edges alike.",
  "inspector.rotaryUntried":
    "No X1 has engraved round a cup from Promptline yet: check in xTool Studio where the design lies and which way up, and try it first on a cup that may go wrong",
  "inspector.grip.outside": "Jaws outside",
  "inspector.grip.inside": "Jaws inside",
  "inspector.grip.rollers": "Rollers",
  "inspector.motorEnd.top": "Top at the motor",
  "inspector.motorEnd.bottom": "Bottom at the motor",
  "hint.grip.outside":
    "The jaws of the chuck grip the object from outside: 5 to 95 mm across, with their extensions to 130 mm",
  "hint.grip.inside":
    "The jaws of the chuck grip the object from inside, such as a ring or an open tumbler",
  "hint.grip.rollers":
    "The object lies on the rollers: straight, 5 to 100 mm across, for areas and pictures. The CO₂ module doesn't work there, so the diode engraves unless a layer names another",
  "hint.motorEnd.top":
    "The top of the artboard lies at the motor, at the left in xTool Studio, as xTool shows a tumbler: on a cup that tapers, the wide end belongs there",
  "hint.motorEnd.bottom":
    "The bottom of the artboard lies at the motor, at the left in xTool Studio, such as for a bottle held at its base",
  "layers.offRollers": "{module} (not on the rollers)",
  "laser.roundCup":
    "The artboard is the surface of a cup unrolled, so no photo of the bed fits under it. xTool Studio measures the cup on the RA3 itself.",
  "check.rotary-co2":
    "The layer {layer} runs on the CO₂ module, which doesn't work with the rollers of the RA3: choose another module for it, or hold the cup in the chuck.",
  "check.rotary-size":
    "An end of the cup is {size} mm across, which the RA3 doesn't hold there: its jaws grip 5 to 130 mm from outside, its rollers carry 5 to 100 mm.",
  "check.rotary-taper":
    "The cup tapers, and the rollers of the RA3 carry straight ones only: hold it in the chuck, where xTool Studio measures it along its length.",
  "check.rotary-line":
    "{count} {count:line runs|lines run} round a cup on the rollers: xTool Studio advises the chuck for lines and the rollers for areas and pictures.",
  "check.wrap-gap":
    "The picture round the cup is {size} mm narrower than the way round, so a gap shows between its ends: make it as wide as the artboard.",
  "check.wrap-overlap":
    "The picture round the cup is {size} mm wider than the way round, so its ends don't meet: make it as wide as the artboard.",
  "model3d.product": "Product picture…",
  "model3d.productTitle": "Product picture",
  "model3d.productHint":
    "From where you look now, in the colour and grain of the material, for a shop or Instagram.",
  "model3d.productMotion": "Shows",
  "model3d.productStill": "Picture",
  "model3d.productTurntable": "Turntable as GIF",
  "model3d.productTurntableVideo": "Turntable as video",
  "model3d.productAssembly": "Parts coming together as GIF",
  "model3d.productAssemblyVideo": "Parts coming together as video",
  "model3d.productBackground": "Background",
  "model3d.productWhite": "White",
  "model3d.productGrey": "Light grey",
  "model3d.productClear": "Transparent (PNG)",
  "model3d.productShape": "Shape",
  "model3d.productSquare": "Square 1:1",
  "model3d.productPortrait": "Portrait 4:5",
  "model3d.productLandscape": "Landscape 3:2",
  "model3d.productStory": "Story 9:16",
  "model3d.productMake": "Make",
  "model3d.productMaking": "Drawing…",
  "model3d.productMade": "{name} is in the chat, ready to download.",
  "model3d.productGaps":
    "The piece isn't whole yet: {gaps} Assemble it by its joints above, or ask the chat to put the parts together.",
  "solidcraft.menu": "Build in SolidCraft (3D)",
  "solidcraft.missing": "SolidCraft isn't installed",
  "solidcraft.missingDetail":
    "Promptline builds the design in 3D in SolidCraft, the open CAD app. Install SolidCraft, then choose Build in SolidCraft again.",
  "solidcraft.failed": "SolidCraft didn't build the design",
  "solidcraft.noThickness":
    "Promptline doesn't know how thick the material is. Choose the material of the drawing in the toolbar, then choose Build in SolidCraft again.",
  "solidcraft.nothingCut":
    "Nothing is cut out. A part to build is a closed outline on a layer that shows and cuts.",
  "solidcraft.notStarted":
    "SolidCraft didn't open its window within {seconds} seconds. Start it yourself, then choose Build in SolidCraft again.",
  "solidcraft.closed":
    "SolidCraft was closed or stopped answering while it built. Choose Build in SolidCraft again.",
  "solidcraft.refused":
    "SolidCraft built {parts} parts, but not these: {names}.",
  "solidcraft.checked": "The 3D model differs from the plates",
  "solidcraft.built": "Built {count} {count:part|parts} in SolidCraft.",
  "solidcraft.builtOne": "Built 1 part in SolidCraft.",
  "solidcraft.incremental": "{rebuilt}, {kept}.",
  "solidcraft.rebuilt": "Rebuilt {count} {count:part|parts}",
  "solidcraft.rebuiltOne": "Rebuilt 1 part",
  "solidcraft.kept": "kept {count} as built",
  "solidcraft.keptOne": "kept 1 as built",
  "solidcraft.spared":
    "{spared} stays as it is, as you may have changed it: this model is in {file}.",
  "solidcraft.problem.body-missing":
    "{part}: SolidCraft didn't build this part.",
  "solidcraft.problem.body-volume":
    "{part}: its volume is {actual} mm³, the plate gives {expected} mm³.",
  "solidcraft.problem.body-place":
    "{part}: it doesn't lie where it was placed.",
  "solidcraft.problem.body-shape":
    "{part}: its outline is mirrored or turned against the plate.",
  "solidcraft.problem.picture-missing":
    "{part}: the picture {picture} is missing.",
  "solidcraft.problem.picture-type":
    "{part}: SolidCraft takes only PNG and JPEG pictures, not {picture}.",
  "solidcraft.problem.picture-place":
    "{part}: the picture {picture} doesn't lie where the plate has it.",
  "solidcraft.problem.picture-side":
    "{part}: the picture {picture} lies on the wrong face.",
  "solidcraft.problem.picture-size":
    "{part}: the picture {picture} has another size than on the plate.",
  "solidcraft.problem.picture-turned":
    "{part}: the picture {picture} is turned by {degrees}° or mirrored against the plate.",
  "solidcraft.problem.loose-marks":
    "Plate {plate}: {count} {count:engraving lies|engravings lie} on no built part, as on a back that no part takes yet.",
  "solidcraft.problem.loose-back":
    "Plate {plate}: {count} {count:engraving lies on no built part. As the name of the plate says, it is|engravings lie on no built part. As the name of the plate says, they are} the back of {part} ({id}): place_parts gives it back with plate {plate}, x {x} and y {y}, turned over sideways, its middle under them, unless it lies turned otherwise.",
  "solidcraft.problem.parts-missing":
    "{count} {count:part|parts} of the plate {plateName} {count:is|are} cut but not in the model ({parts}). {count:Place it, as where it is glued on, unless it doesn't belong to the build, as a spare|Place them, as where they are glued on, unless they don't belong to the build, as spares}.",
  "solidcraft.problem.layer-hidden":
    "The layer {layer} is hidden: its {count} {count:object on the plates stays|objects on the plates stay} out of the model, as out of the laser's job.",
  "solidcraft.problem.side-in":
    "{part}: its engraved side faces in, but the plate {plateName} says outside.",
  "solidcraft.problem.side-out":
    "{part}: its engraved side faces out, but the plate {plateName} says inside.",
  "solidcraft.problem.side-odd":
    "{part}: its engraving faces the other way than those of the other parts: it is likely turned over.",
  "solidcraft.problem.overlap":
    "{a} and {b} run into each other by {volume} mm³.",
  "solidcraft.problem.fit-empty":
    "{part}: {length} mm of its slots stay empty, as no finger goes in: it lies turned, mirrored, the wrong way up or in the wrong place.",
  "solidcraft.problem.fit-inside":
    "{part}: {length} mm of its fingers and edges lie inside {into}.",
  "solidcraft.problem.below-floor":
    "{part}: it reaches {length} mm below the floor.",
  "solidcraft.problem.floating": "{part}: it touches no other part.",
  "solidcraft.problem.pin-tight":
    "{pin} is larger than its hole or slot in {part}: it reaches {length} mm into the material around it. Make the hole or slot as large as {pin}.",
  "solidcraft.problem.pin-loose":
    "{pin} fills only {share} % of its hole in {part}: it turns loose or doesn't grip. Give the hole the shape and the size of {pin}.",
  "solidcraft.problem.mark-upside-down":
    "{part}: engravings stand on their heads ({marks}): the wall is turned upside down.",
  "solidcraft.problem.mark-sideways":
    "{part}: engravings lie on their sides ({marks}): the wall is turned by 90°.",
  "solidcraft.problem.joint-left":
    "The joint {joint} stays out: its parts aren't both placed.",
  "solidcraft.problem.turns-free":
    "{part} turns in the round hole of {base}, but no joint lets it turn: give it a hinge along the axis of the hole, or glue it on {base} where it holds fast.",
  "solidcraft.problem.slides-free":
    "{part} slides {length} mm in the slot of {base}, but no joint lets it slide: give it a slide along the slot, or glue it on {base} where it holds fast.",
  "solidcraft.problem.joint-short":
    "The joint {joint} moves {part} only {range} of the {length} that the hole of {base} gives: set min and max to the whole way.",
  "solidcraft.problem.joint-failed":
    "SolidCraft didn't make the joint {joint}: {why}",
  "solidcraft.problem.joint-blocked":
    "The joint {joint} moves only to {reached} instead of {wanted}: then it runs into {by}.",
  "solidcraft.problem.joint-unchecked":
    "The joint {joint} was checked only up to {reached}: SolidCraft took too long for the rest.",
  "laser.open": "xTool devices",
  "laser.menu": "xTool Devices…",
  "laser.title": "xTool devices",
  "laser.devices": "Devices",
  "laser.deviceNamed": "xTool {device}",
  "laser.area": "{width} × {height} mm",
  "laser.notPaired": "Not paired",
  "laser.inUse": "The drawing is set up for this device",
  "laser.forgetDevice": "Remove the pairing of the {device}",
  "laser.addDevice": "Pair a device",
  "laser.addHint":
    "Promptline looks for an X1 or a C1 in your network. Pair it, then press the button on it.",
  "laser.addressHintAny":
    "Where the search finds nothing, the address that the device shows in its settings",
  "laser.noneFoundAny":
    "No X1 or C1 found. Is it on, in the same network? Or enter its IP address.",
  "laser.allPaired":
    "Every device found is paired already. Is the other one on, in the same network? Or enter its IP address.",
  "laser.back": "Back",
  "laser.c1Unpaired":
    "Pair your C1 to scan its mat or fetch its last scan: the chat then places your parts on the material that lies on it.",
  "laser.o1Unpaired":
    "Pair your O1 by its button, and Promptline reads which board lies in it and scans it with Start scan. Fetch last scan takes the newest scan of its board, from xTool Studio or Promptline, paired or not.",
  "laser.o1Scan": "Fetch last scan",
  "laser.tipO1Scan":
    "Fetch the last scan of the board, from xTool Studio or from Promptline",
  "laser.o1ScanHint":
    "Promptline takes the last scan of the board, the one that xTool Studio keeps or its own, whichever is newer. The artboard becomes that board, and the chat places your prints on the material that lies on it. You print in xTool Studio.",
  "laser.tipStartO1": "Scan the board in the O1 now",
  "laser.startO1Hint":
    "The O1 scans the board that lies in it, as xTool Studio does: it goes home, measures how high the board stands and runs its scanner over it, about 1 minute for the small board and 2 for the large one. A window asks first. The scan lies under the drawing, the artboard becomes the board, and the chat places your prints on the material on it. Nothing is printed.",
  "laser.o1Board": "Take the board in the O1",
  "laser.tipO1Board":
    "Read which board lies in the O1 and make the artboard that board",
  "laser.o1BoardHint":
    "The O1 says which board lies in it, the large or the small one; Promptline only reads it, and nothing moves.",
  "laser.o1Boarding": "Reading the board …",
  "laser.o1BoardDone":
    "The {board} lies in the O1: the artboard is that board.",
  "laser.o1BoardNone":
    "The O1 says no board that Promptline knows, such as the one for textiles: choose the board in the inspector.",
  "laser.boardLarge": "large board",
  "laser.boardSmall": "small board",
  "laser.boardLargeOf": "large board",
  "laser.boardSmallOf": "small board",
  "laser.boardScanned":
    "The scan of the {board} lies under the drawing, {width} × {height} mm. Found {count} {count:piece|pieces} of material: {area} cm² to print on.",
  "laser.boardScannedNone":
    "The scan of the {board} lies under the drawing, {width} × {height} mm. No material found: tell the chat where it lies.",
  "laser.problemNoBoardScan":
    "There is no scan of the O1's board yet: start one with Start scan, or scan the board in xTool Studio.",
  "laser.scanHint":
    "Promptline fetches the last scan that the C1 keeps, whether Start scan, the C1 itself or xTool Studio made it.",
  "laser.tipStartC1": "Scan the mat loaded in the C1 now",
  "laser.startC1Hint":
    "The C1 pulls the loaded mat through its scanner, as the scan button of xTool Studio does. A window asks first. The scan lies under the drawing, and the chat places parts on the material on it. Nothing is cut.",
  "laser.scan": "Fetch last scan",
  "laser.scanning": "Fetching the scan …",
  "laser.scanned":
    "The scan of the mat lies under the drawing, {width} × {height} mm. Found {count} {count:piece|pieces} of material: {area} cm² to place parts on.",
  "laser.scannedNone":
    "The scan of the mat lies under the drawing, {width} × {height} mm. No material found: tell the chat where it lies.",
  "laser.freeHint":
    "Of a sheet used before, only what is still blank: 3 mm clear of its edges, the holes of earlier cuts and anything printed or cut on it. Nesting then fills that.",
  "laser.free": "Find free area",
  "laser.freeing": "Looking for the free area …",
  "laser.freed":
    "{area} cm² of the sheet are free, in {count} {count:area|areas}: Nest on the artboard fills {count:it|them}.",
  "laser.freedNone":
    "No free area is left on the sheet, the margin taken off: the zone stays as it was.",
  "laser.cutHint":
    "Shapes printed on paper: scan the sheet at the C1, then this fetches the scan and draws a cut line around each shape, 1.5 mm away, in one step.",
  "laser.cut": "Cut around print",
  "laser.cutPrint": "Cut around print",
  "laser.tipCutPrint":
    "Draw a cut line around each shape printed on the material in the photo",
  "laser.cutPrintHint":
    "Material printed before, such as on the O1: lay it on the bed and take a photo or a detail photo, then this draws a cut line around each printed shape, 1.5 mm away, where the photo shows it, in one step, also around print at the edge of the material. A hole, and a holder that is lighter than the material, are no print. White print: tick White print too and take the magnets off first, which the photo doesn't tell from it. Material lasered before: tick Leave burns, and black and brown marks stay uncut, black print too.",
  "laser.cuttingPrint": "Finding the print on the photo …",
  "laser.cutPrintDone":
    "{count} cut {count:line|lines} around the print, on the layer that cuts. Leave the material on the bed as it was photographed.",
  "laser.cutPrintNone":
    "Nothing on the photo is printed clearly darker or more colourful than the material.",
  "laser.problemNoPhoto":
    "The drawing has no photo of the X1's bed under it: take a photo or a detail photo first.",
  "laser.printLight": "White print too",
  "laser.printBurns": "Leave burns",
  "laser.o1Cut": "Cut around print",
  "laser.tipO1Cut":
    "Fetch the last scan of the board and draw a cut line around each printed shape",
  "laser.o1CutHint":
    "What the O1 printed: scan the board with Start scan or in xTool Studio, then this fetches the last scan and draws a cut line around each printed shape, 1.5 mm away, in one step. The O1 cuts nothing: a laser or the C1 cuts the lines.",
  "laser.o1CutDone":
    "{count} cut {count:line|lines} around the print, on the layer that cuts, where the scan shows it on the board.",
  // The series on the O1's board: blanks, parts that the X1 cut, and jigs.
  "laser.o1Blanks": "Place on blanks",
  "laser.tipO1Blanks":
    "Fetch the last scan and put the design onto each blank on the board",
  "laser.o1BlanksHint":
    "Lay blanks such as keychains or coasters loose on the board, apart from each other, and scan it. This fetches the last scan and puts the selected design onto each blank, turned as the blank lies and made smaller where it doesn't fit, never larger. Placed on one blank first, the design goes onto every blank of the same outline the same way. For the next round, lay new blanks down, scan and press it again: the prints of the last round go, and the design lies on the new blanks as it did on those. You print in xTool Studio.",
  "laser.o1Blanking": "Fetching the scan and finding the blanks …",
  "laser.o1BlanksDone":
    "The design lies on {count} {count:blank|blanks}, on plate {plate}.",
  "laser.o1BlanksSmaller": "{count} of them made smaller to fit.",
  "laser.o1RoundGone": "The prints of the round before are gone.",
  "laser.o1RoundStays":
    "{count} {count:object|objects} of the round before that you changed {count:stays and prints|stay and print} again: delete {count:it|them} if {count:it is|they are} printed.",
  "laser.o1Parts": "Print onto cut parts",
  "laser.tipO1Parts":
    "Fetch the last scan and lay each part's print exactly onto that part",
  "laser.o1PartsHint":
    "The X1 cut the parts of your design: lay them loose on the board, any way round, and scan it. This fetches the last scan, tells each part by its outline and lays its print exactly onto it, without marks. A part turned over gets no print: turn it over and scan again. You print in xTool Studio.",
  "laser.o1Parting": "Fetching the scan and matching the parts …",
  "laser.o1PartsDone":
    "Prints lie on {printed} of {parts} {parts:part|parts}, on plate {plate}.",
  "laser.o1PartsMissing": "Not on the board: part {list}.",
  "laser.o1PartsTurned":
    "Turned over: part {list}. Turn it over and scan again.",
  "laser.o1PartsStrangers":
    "{count} {count:outline on the board is|outlines on the board are} no part.",
  "laser.o1Jig": "Make a jig",
  "laser.tipO1Jig": "Make a jig for the X1 with a pocket for each blank",
  "laser.o1JigHint":
    "Select the outline of a blank, or lay one blank on the board and scan it. This makes a jig on a plate of the X1: a pocket for each blank that the board takes, a notch to lift it out, the bottom right corner cut off, and an L-shaped corner stop. Cut both, lay the stop into the top left corner of the board and the jig against it. Save it as a template to use it again.",
  "laser.o1Jigging": "Making the jig …",
  "laser.o1JigDone":
    "A jig of {width} × {height} mm with {count} {count:pocket|pockets}, on plate {plate}: cut it on the X1.",
  "laser.o1JigFill": "Print into the jig",
  "laser.tipO1JigFill": "Put the design into every pocket of the jig",
  "laser.o1JigFillHint":
    "Lay the blanks into the jig and the jig on the board, against its corner stop, or anywhere where the scan finds it. This puts the selected design into every pocket, one print job for all. You print in xTool Studio.",
  "laser.o1JigFilling": "Placing the design into the pockets …",
  "laser.o1JigFillStop":
    "The design lies in {count} {count:pocket|pockets}, on plate {plate}, the jig against its corner stop.",
  "laser.o1JigFillScan":
    "The design lies in {count} {count:pocket|pockets}, on plate {plate}, where the scan found the jig.",
  "laser.experimentalO1Hint":
    "Not yet tested on a real O1: check the placement in xTool Studio before you print, and tell whether it works.",
  // A blank traced exactly on the scan under the drawing by a click on it.
  "laser.o1Trace": "Trace blank",
  "laser.tipO1Trace":
    "Click on a blank on the scan: its outline follows the rim exactly",
  "laser.o1TraceHint":
    "Every scan finds the blanks on its own, also clear acrylic by its rim. Where one is missing or not quite right, click this, then on the blank on the scan: its outline follows the rim exactly, with lines, arcs and smooth curves, as a helper that pictures and series go onto.",
  "laser.o1TraceClick": "Click on the blank on the scan. Esc ends without one.",
  "laser.o1Tracing": "Tracing the blank …",
  "laser.o1TraceDone":
    "Blank traced: {lines} {lines:line|lines}, {arcs} {arcs:arc|arcs} and {curves} {curves:curve|curves}; its rim lies {rms} mm from the outline on average, {max} mm at most.",
  "laser.o1TraceUnsure":
    "The rim didn't show everywhere: check the outline on the scan.",
  "laser.boardUnsure":
    "{count} of them not sure: Trace blank and a click on it follows its rim.",
  "trace.look.title": "Finding the blanks",
  "trace.look.rough": "Found roughly: {of}",
  "trace.look.rim": "Following the rims: {done} of {of}",
  "trace.look.fitted": "Shapes fitted: {of}",
  "trace.blankName": "Blank",
  "o1.problemNoBlanks":
    "The scan finds no blanks on the board: lay them on it, apart from each other, and scan again.",
  "o1.problemNoDesign": "Select the design first.",
  "o1.problemNoParts":
    "The drawing has no parts that the X1 cuts: closed shapes on a layer that cuts.",
  "o1.problemNoPrints":
    "Nothing is printed on the parts: put a print that the O1 prints onto each part.",
  "o1.problemNoneFound":
    "The scan finds no parts on the board: lay them on it and scan again.",
  "o1.problemNoJig":
    "The drawing has no jig: make one with Make a jig, or insert one kept as a template.",
  "o1.problemNoBlank":
    "Select the outline of a blank, or lay a blank on the board and scan it.",
  "o1.problemTooLarge": "The blank is too large for a jig on the O1's board.",
  "o1.problemNoPlate": "The drawing takes no plate more: remove one first.",
  "o1.problemChanged":
    "The drawing changed while the prints went into place: do it once more.",
  "o1.look.blanks": "Placing on the blanks",
  "o1.look.blanksCount": "{count} {count:blank|blanks}",
  "o1.look.parts": "Printing onto the cut parts",
  "o1.look.partsCount": "{count} {count:part|parts}",
  "o1.look.jig": "Printing into the jig",
  "o1.look.jigCount": "{count} {count:pocket|pockets}",
  "inspector.nestSheet":
    "Nest on One Sheet: {machines} ({width} × {height} mm)",
  "hint.nestSheet":
    "Nest the selection within one sheet that both machines take, from the top left corner of each plate, its corners marked: the O1 prints and the cutter cuts the same layout. Turn parts counts here too",
  "command.nestSheet": "Nest on One Sheet for Print and Cut",
  "words.nestSheet": "sheet, print and cut, shared layout, O1, X1, C1, nest",
  "laser.cutting": "Fetching the scan and finding the print …",
  "laser.cutDone":
    "{count} cut {count:line|lines} around the print, on the layer that cuts. Leave the sheet on the mat as it was scanned.",
  "laser.cutNone":
    "The scan lies under the drawing, but nothing on it is printed clearly darker or more colourful than the paper.",
  "laser.problemNoScan":
    "The C1 has no scan yet: start one with Start scan, at the C1 or in xTool Studio.",
  "laser.problemOutOfReach":
    "The red dot doesn't reach that point: click further inside the bed.",
  "laser.problemBedRaised":
    "The measurement broke off, and the bed of the {device} may still stand raised. Measure the height again, here or in xTool Studio: that lowers the bed first.",
  "laser.problemLidOpen":
    "The lid of the {device} is open: close it and try again.",
  "laser.problemBusy":
    "The {device} is busy with something else: wait until it is done, then try again.",
  "laser.problemWrongBoard":
    "No board lies in the O1 that it can scan: put in the large or the small print board.",
  "laser.problemNoMaterial":
    "No mat is loaded in the C1: load the mat with the material, then try again.",
  "laser.problemScanFailed":
    "The {device} couldn't scan: take away what stands out, check that the scanner's window is clean, then try again.",
  "laser.problemHomeFailed":
    "The {device} couldn't go home, the first move of the scan, and scanned nothing. Check that its lid and doors are closed, that the board lies flat in its place, that nothing is in the way of its head, and that it shows no error, then start the scan again. Or scan the board in xTool Studio and take that scan with Fetch last scan.",
  "laser.unpaired":
    "Pair your X1 to photograph its bed: Promptline finds the material on it, and the chat places your parts on it.",
  "laser.search": "Search",
  "laser.searching": "Searching the network …",
  "laser.address": "IP address",
  "laser.pair": "Pair",
  "laser.pairAddress": "Pair by IP",
  "laser.pressButton":
    "Press the button on the {device} now to allow Promptline.",
  "laser.paired": "Paired with {name} at {ip}.",
  "laser.camera": "Camera",
  "laser.cameraFar": "Overview (lid)",
  "laser.cameraNear": "Close-up (head)",
  "laser.material": "Material",
  "laser.materialOther": "Other",
  "laser.thickness": "Thickness (mm)",
  "phone.jobTakes": "Takes about {time}",
  "phone.jobHint": "estimated; the laser doesn't tell its time",
  "phone.jobGuessed": "a rough estimate, no material is chosen yet",
  "phone.jobStart": "It Runs Now",
  "phone.jobLeft": "About {time} left",
  "phone.jobEnd": "done at about {time}",
  "phone.jobOver": "The estimated time is up: look after the laser.",
  "phone.jobStop": "Stop the Clock",
  "phone.jobDone": "Done",
  "live.toggle": "Live video",
  "live.far": "Overview",
  "live.near": "Close-up",
  "live.camera": "Camera",
  "live.mark": "LIVE",
  "live.fps": "{fps} fps",
  "live.off": "Live video off",
  "live.starting": "Starting the live video …",
  "live.paused": "Paused for a photo",
  "live.elsewhere":
    "The X1 is showing its live video elsewhere right now, for example in Home Assistant or xTool Studio.",
  "live.unavailable":
    "Live video not available – The live video appears as soon as the xTool X1 is switched on and connected.",
  "live.unsupported":
    "This computer can't decode the X1's video (H.264), so it shows no live video.",
  "live.again": "Try again",
  "live.stop": "Stop the live video",
  "live.still": "Still · tap for live video",
  "live.zoom": "Zoom",
  "live.zoomIn": "Zoom in",
  "live.zoomOut": "Zoom out",
  "live.zoomFit": "Fit the picture",
  "live.zoomHint":
    "Live picture: scroll or pinch to zoom, drag to move, double-click to zoom in or fit; keys + − 0 and the arrows",
  "live.full": "Full screen",
  "live.fullExit": "Exit full screen",
  "phone.liveTab": "Live",
  "phone.liveTitle": "Live video",
  "phone.livePip": "Picture in Picture",
  "phone.liveStop": "Stop",
  "phone.liveStart": "Start Live Video",
  "phone.liveSwitched": "Camera switched: {camera}",
  "phone.liveNoPip": "This browser can't show the video in picture in picture.",
  "phone.liveNoPipApp":
    "On the iPhone, picture in picture works in Safari only, not in the app on the home screen: open {address} in Safari.",
  "phone.liveFrames":
    "This browser doesn't play the video: still pictures, about ten a second.",
  "phone.liveIdle": "The live video stopped after 10 minutes without a touch.",
  "phone.livePipEnded": "Picture in picture stopped after 30 minutes.",
  "phone.liveFailed": "The video doesn't play here.",
  "phone.liveBehind": "About {seconds} s behind",
  "phone.liveSafari": "Open in Safari",
  "phone.liveSafariWhy": "Picture in picture works only in Safari.",
  "phone.liveSafariOpened": "Opened in Safari",
  "phone.liveSafariPaste":
    "Paste it in Safari. The link works for 2 minutes and only once.",
  "phone.liveSafariLink": "Link for Safari",
  "phone.liveSafariTrust":
    "The first time, Safari warns about Promptline's own certificate: tap “Show Details”, then “visit this website”.",
  "phone.liveSafariCopy": "Copy Link",
  "phone.liveSafariCopied": "Copied",
  "phone.handoverExpired":
    "The link has expired. Tap “Open in Safari” in the app again.",
  "laser.live": "Live video",
  "laser.liveHelp":
    "Shows what a camera of the X1 sees right now: the overview camera's video on the canvas too, under the drawing, straight where its photo would lie. It pauses for each photo and stops when Promptline is hidden or after 10 minutes without use.",
  "laser.capture": "Take photo",
  "laser.capturing": "Taking the photo …",
  "laser.shot":
    "Found {count} {count:piece|pieces} of material: {area} cm² to place parts on.",
  "laser.gleams":
    "{count} of the holders {count:is perhaps|are perhaps} only a gleam of light.",
  "laser.unsureEdges":
    "{count} {count:edge|edges} of the material, dashed on the canvas, {count:is|are} only a guess: a shadow across a board looks like an edge. Check {count:it|them} before you cut there, or take the photo again without the shadow.",
  "laser.shotNone":
    "No material found. Clear acrylic shows the honeycomb: tell the chat where it lies.",
  "laser.holders":
    "{count} {count:holder|holders} on the photo, such as {count:a clamp|clamps}: no material. Keep {count:it|them} free, so that no part lies on {count:it|them}.",
  "laser.holdersKept":
    "The {count} {count:holder on the photo is|holders on the photo are} kept free.",
  "laser.keepHolders": "Keep holders free",
  "laser.holdersDone":
    "Kept {count} {count:area|areas} free around the holders. Undo takes {count:it|them} back.",
  "laser.looksLike": "Looks like {material}",
  "laser.mayBe": "Perhaps {material}",
  "laser.suggestionWhy":
    "A guess from the colour and the texture of the largest piece, {percent} % sure. Check it before you cut.",
  "laser.take": "Use",
  "laser.taken": "The layers now have the values of {material}.",
  "laser.takenNoLayer":
    "{material} is chosen; no layer has a process that it has values for.",
  "laser.kind.poplar": "poplar plywood",
  "laser.kind.birch": "birch plywood",
  "laser.kind.walnut": "walnut",
  "laser.kind.mdf": "MDF",
  "laser.kind.cardboard": "cardboard",
  "laser.kind.card": "card",
  "laser.kind.acrylic-white": "white acrylic",
  "laser.kind.acrylic-black": "black acrylic",
  "laser.kind.leather": "leather",
  "laser.kind.slate": "slate",
  "laser.showPhoto": "Show the photo or scan",
  "laser.keepPhoto": "Save the photo with the project",
  "laser.showFound": "Show the material detection",
  "laser.removePhoto": "Remove the photo or scan",
  "laser.align": "Align the camera",
  "laser.alignHint":
    "Add the test cross, score it in xTool Studio on card under all five crosses without moving it, then align.",
  "laser.addCross": "Add test cross",
  "laser.aligning": "Looking for the crosses …",
  "laser.measureHint":
    "Measure the height as xTool Studio does: click Measure Height, then the material in the picture; with Several Points, click up to 9 points, then Measure. The head moves there, measures with the red dot and moves back.",
  "laser.measure": "Measure Height",
  "laser.experimental": "Experimental",
  "laser.experimentalHint":
    "Not yet tested on a real X1: the head moves. Try it with room above the material, and tell whether it works.",
  "laser.experimentalScanHint":
    "Not yet tested on a real O1 or C1: the device moves to scan. Watch the first scan, and tell whether it works.",
  "laser.actions": "What the device does",
  "laser.help": "What “{action}” does",
  "laser.captureHint":
    "Takes a photo of the bed with the camera chosen, its light on, and lays it straight onto the artboard for the thickness, or the height measured. Promptline finds the material on it, which nesting then fills.",
  "laser.tipCapture": "Photograph the bed and find the material on it",
  "laser.tipLive": "Watch a camera of the X1 live",
  "laser.tipCaptureMeasured":
    "A photo, then the height of the largest piece by the red dot",
  "laser.tipOnMaterial":
    "A photo with its height, your design onto the largest piece, then xTool Studio",
  "laser.tipMeasure": "Measure the height where you click in the picture",
  "laser.tipMosaic": "A sharp photo of the selection by the close camera",
  "laser.tipAlign": "Align the camera with the laser by the scored test cross",
  "laser.tipScan": "Fetch the last scan of the mat from the C1",
  "laser.tipCut":
    "Fetch the scan and draw a cut line around each printed shape",
  "laser.tipFree": "Find what of a sheet used before is still free",
  "laser.measurePoints": "Several Points",
  "laser.measurePick":
    "Click the material where the red dot should measure, away from its edges.",
  "laser.measurePickPoints":
    "Click up to 9 points on the material, away from its edges, then Measure.",
  "laser.measurePickCount": "{points} of 9 points: click more, or Measure.",
  "laser.measurePickGo": "Measure",
  "laser.measuring": "Measuring with the red dot …",
  "laser.measureAsk": "Measure with the red dot?",
  "laser.measureDetail":
    "The X1 moves its laser head to each point and back, and may raise its bed for a moment, then lowers it again. Close the lid, keep your hands out, and leave nothing on the bed that stands higher than the material at the point.",
  "laser.measureGo": "Measure",
  "laser.measuredHeight":
    "Measured a height of {height} mm, as xTool Studio shows it.",
  "laser.measuredHeights":
    "Measured {points} points from {low} to {high} mm, {height} mm on average.",
  "laser.heightPhotoNow": "The photo lies at this height now.",
  "laser.heightPhotoNext": "The next photo lies at this height.",
  "laser.heightKept": "Photos lie at the measured height of {height} mm.",
  "laser.forgetHeight": "Forget",
  "laser.measureDeclined": "Nothing was measured.",
  "laser.measureNoPiece":
    "Nothing was measured: no material lies where the red dot reaches.",
  "laser.measureFailed": "Nothing was measured: {problem}",
  "laser.captureMeasured": "Photo with Height",
  "laser.captureMeasuredHint":
    "Takes a photo with the overview camera, measures the height with the red dot once you allow it, at the middle of your design where it lies on the material, else at the middle of the largest piece, and lays the photo at that height, as xTool Studio does.",
  "laser.capturingMeasured": "Taking the photo and measuring …",
  "laser.mosaicHint":
    "Detail photo: the close camera photographs the selection, else the largest piece, else the whole bed, part by part as the head moves, sharper than the overview camera.",
  "laser.captureMosaic": "Detail Photo (Close Camera)",
  "laser.onMaterial": "Place on Material",
  "laser.onMaterialHint":
    "In one go: a photo with the height, then your selection, else the whole drawing, goes onto the middle of the largest piece found, at its own size, and opens in xTool Studio.",
  "laser.onMaterialDone": "Placed on the material and opened in xTool Studio.",
  "laser.onMaterialTooLarge":
    "Placed in the middle of the largest piece, but it is larger than the piece: move it or make it smaller, then open it in xTool Studio.",
  "laser.onMaterialNothing":
    "There is nothing to place: draw or select a design first.",
  "laser.onMaterialNoPiece":
    "No material was found on the bed, so nothing was placed.",
  "laser.onMaterialRefused":
    "The drawing changed meanwhile, so nothing was placed or opened in xTool Studio. Try it again.",
  "laser.mosaicAsk": "Take a detail photo with the close camera?",
  "laser.mosaicDetail":
    "The X1 moves its laser head over {stops} places of the bed and takes a photo at each, about {minutes} min in all, then the head goes home. Close the lid and keep your hands out.",
  "laser.mosaicGo": "Take Photos",
  "laser.startScan": "Start scan",
  "laser.startScanGo": "Scan",
  "laser.startScanning": "Asking the {device} …",
  "laser.scanDeclined": "Not scanned: the scan wasn't confirmed.",
  "laser.o1StartAsk": "Scan the board in the O1?",
  "laser.o1StartDetail":
    "The O1 goes home, measures how high the {board} stands and runs its scanner over it, about {minutes} min. Nothing is printed. Keep your hands off the board.",
  "laser.c1StartAsk": "Scan the mat in the C1?",
  "laser.c1StartDetail":
    "The C1 pulls the loaded mat through its scanner, about a minute. Nothing is cut. Keep your hands off the mat.",
  "laser.scanStep.check": "Checking the {device} …",
  "laser.scanStep.home": "The {device} goes home … ({done} of {of})",
  "laser.scanStep.measure":
    "The {device} measures how high the board stands … ({done} of {of})",
  "laser.scanStep.scan": "The {device} scans … ({done} of {of})",
  "laser.scanStep.fetch": "Fetching the scan … ({done} of {of})",
  "laser.scanStep.stitch": "Joining the strips … ({done} of {of})",
  "laser.mosaicStarting": "Planning the detail photo …",
  "laser.mosaicProgress": "Detail photo: {done} of {of} photos …",
  "laser.mosaicTaken": "Joined from {stops} photos of the close camera.",
  "laser.mosaicDeclined": "The head stayed: no detail photo.",
  "laser.mosaicCancelled":
    "Cancelled after {done} of {of} photos; the head went home, and the bed photo stays as it was.",
  "laser.mosaicCancel": "Cancel Detail Photo",
  "laser.mosaicCancelling": "Stopping after the photo of the moment …",
  "laser.mosaicOutside":
    "The selection lies beyond the bed of the X1: select something on it, or nothing for the whole bed.",
  "laser.aligned": "Found {found} of {of} crosses; the camera is aligned.",
  "laser.alignedWithin":
    "Found {found} of {of} crosses; the camera is aligned, each cross within {off} mm.",
  "laser.alignedNone":
    "Too few crosses found to align the camera by, so it stays as it was. Does the scored card lie under the crosses, not moved since, the lid closed?",
  "laser.refusedThickness": "The thickness is a number from 0 to 60 mm.",
  "laser.problemUnreachable":
    "The {device} doesn't answer. Is it on and in the same network?",
  "laser.problemPairing": "The {device} wants to be paired again.",
  "laser.problemPairingTimeout":
    "Nobody pressed the button on the {device} in time.",
  "laser.problemPairingBlocked": "The {device} refused the pairing.",
  "laser.problemTimeout": "The {device} took too long to answer.",
  "laser.problemClosed": "The connection to the {device} closed.",
  "laser.problemRefused": "The {device} refused: {message}",
  "laser.problemFailed": "Promptline couldn't finish this: {message}",
  "laser.problemTransfer": "The picture didn't arrive whole. Try again.",
  "laser.problemCalibration":
    "The camera of the {device} has no calibration that Promptline can read. Open the {device} once in xTool Studio, which keeps a copy of it, then try again.",
  "pass.title": "Prints on the O1",
  "pass.none":
    "Prints once: colour on white. Several prints go on the same object at the same place, each with its own ink and mask.",
  "pass.add": "Add print",
  "pass.preset.acrylic": "Acrylic from behind (night light)",
  "pass.preset.color-white-color": "Colour · White · Colour",
  "pass.preset.transfer": "UV-DTF sticker",
  "pass.preset.transfer-gold": "UV-DTF sticker with gold foil",
  "pass.print": "Print {at}",
  "pass.file": "Print {at} ({ink})",
  "pass.ink": "Ink",
  "pass.ink.color": "Colour",
  "pass.ink.color-white": "Colour on white",
  "pass.ink.white": "White",
  "pass.ink.varnish": "Varnish",
  "pass.ink.raised-white": "Raised white",
  "pass.ink.raised-varnish": "Raised varnish",
  "pass.ink.relief": "Relief from depth map",
  "pass.finish": "Finish",
  "pass.finish.gloss": "Glossy",
  "pass.finish.matte": "Matte",
  "pass.finish.gold": "Gold foil",
  "pass.choke": "White smaller (mm)",
  "pass.thickness": "Height (mm)",
  "pass.show": "Show {name}",
  "pass.hide": "Hide {name}",
  "pass.up": "Print earlier",
  "pass.down": "Print later",
  "pass.remove": "Remove {name}",
  "pass.open": "Open in xTool",
  "pass.openAll": "Open all in xTool",
  "pass.mask": "Where {name} prints",
  "pass.start": "Starts from",
  "pass.start.all": "The whole picture",
  "pass.start.printed": "What isn't paper white",
  "pass.start.none": "Nothing",
  "pass.tool.pick": "Pick colour off",
  "pass.tool.pick-keep": "Pick colour on",
  "pass.tool.brush": "Brush on",
  "pass.tool.brush-off": "Brush off",
  "pass.tolerance": "Tolerance (%)",
  "pass.connected": "Connected area only",
  "pass.brush": "Brush (mm)",
  "pass.fillHoles": "Fill holes up to (mm²)",
  "pass.specks": "Remove specks up to (mm²)",
  "pass.grow": "Grow (mm, less than 0 shrinks)",
  "pass.smooth": "Smooth edge (mm)",
  "pass.invert": "Invert",
  "pass.clearMask": "Reset mask",
  "pass.mirror": "Mirrored, printed from behind",
  "pass.align": "Align to print",
  "pass.look.white": "On material with white",
  "pass.look.bare": "On material without white",
  "pass.noPrint":
    "Print {at} prints nothing: no picture on this plate has a visible print of that number.",
  "pass.unreadable": "The picture {name} couldn't be read for its prints.",
  "pass.noScan":
    "Scan the board of the O1 first: Start scan, or fetch the last scan.",
  "pass.aligned":
    "Laid onto the print: moved {dx} mm, {dy} mm, turned {turn}°. Residual {residual} mm.",
  "pass.notAligned":
    "The scan shows nothing like the picture near where it lies.",
  "pass.hint.pick": "Click a colour of the picture.",
  "pass.hint.brush": "Paint over the picture.",
  "xtool.notOpened": "The drawing couldn't be opened in xTool Studio.",
  "xtool.notInstalled":
    "xTool Studio isn't installed where its installer puts it.",
  "xtool.notStarted":
    "The system didn't start xTool Studio ({why}), such as where it is set to run as an administrator or a virus scanner blocks it. Open the file there yourself: {file}",
  "xtool.newTab":
    "xTool Studio shows the new state in a new tab, “{tab}”. You may close the tab “{earlier}” with the state before, if it is still open.",
  "xtool.noValues":
    "{count} {count:layer has|layers have} no power and no speed.",
  "xtool.noValuesWhy":
    "Without values: {layers}. xTool Studio would start there with 1 % of the power at 20 mm/s, which hardly marks anything. Choose the material above the layers, which sets both, or type them at the layer. Go on only where you set them in xTool Studio yourself.",
  "xtool.openAnyway": "Open All the Same",
  "xtool.saveAnyway": "Save All the Same",
  "xtool.left": "xTool Studio got all but {count} {count:object|objects}.",
  "xtool.leftWhy":
    "xTool Studio takes no picture that can't be read, and no text without an outline: {names}.",
  "file.dxfKind": "DXF for laser software",
  "file.pngKind": "PNG picture, 300 dpi",
  "file.dxfWhy":
    "DXF takes no pictures, and no texts without an outline: {names}.",
  "file.svgKind": "SVG for xTool Studio",
  "file.notExported": "{file} couldn't be exported.",
  "file.textsLeft": "{file} lacks {count} {count:text|texts}.",
  "file.textsWhy":
    "These texts have no outline, as an older Promptline left them: write them again with the text tool: {names}.",
  "file.import": "Import…",
  "file.importKind":
    "Drawings, PDFs, pictures, xTool Studio and xTool Creative Space projects",
  "xs.group": "Group",
  "xs.layer": "Layer",
  "file.notImported": "{file} couldn't be imported.",
  "file.importEmpty": "It has no shapes that Promptline can draw.",
  "file.otherTab":
    "Another tab was opened before Promptline was done. Go back to the tab of the drawing and start again.",
  "file.webpUnread":
    "Promptline reads a WebP through its window, which couldn't read this one: {why}.",
  "import.title": "{file} is in the drawing",
  "import.titles": "{count} files are in the drawing",
  "import.hint":
    "What the machine does with it, by its colours, lines and layer names. Change here what is wrong; a click on a name selects those shapes.",
  "import.select": "Select these shapes",
  "import.reach": "F6 leads to the list, to change it.",
  "import.lines": "{color} lines",
  "import.dashed": "Dashed lines",
  "import.centre": "Centre lines",
  "import.area": "Filled areas",
  "import.wide": "Wide lines",
  "import.picture": "Drawing",
  "import.clear": "Without a colour",
  "file.importLeft": "{file} came in without some of its elements.",
  "file.importWhy": "Promptline doesn't draw these yet: {kinds}.",
  "file.pastedPdf": "Pasted PDF",
  "file.pdfPictures": "pictures",
  "file.pdfDashed": "dashed",
  "file.pdfChanged": "{file} came in with some changes.",
  "file.pdfLocked":
    "The PDF is locked by a password: open it in a PDF viewer and save it without one.",
  "file.noPdf": "It holds no PDF.",
  "file.aiNoPdf":
    "It holds no PDF: save it in Illustrator with “Create PDF Compatible File”, or as a PDF.",
  "file.pdfLoose":
    "Text without an outline stayed out, as the PDF doesn't hold its font: {texts}. Turn the text into outlines where it was made, or write it anew with the text tool.",
  "file.pdfPartly":
    "{count} {count:path reaches|paths reach} beyond a clip and came in whole.",
  "file.pdfPagesLeft":
    "Pages {pages} stayed out: a drawing has {max} plates at most, and no further ones beside variants.",
  "file.pdf.gradient": "Gradients stayed out.",
  "file.pdf.pattern": "Patterns came in as black.",
  "file.pdf.dash":
    "Dashed lines came in solid, on a layer of their own: score them where they are folds.",
  "file.pdf.mask":
    "Shadows and fades came in whole, without their transparency.",
  "file.pdf.vertical-text": "Vertical text stayed out.",
  "file.pdf.large-picture": "Pictures over 40 megapixels stayed out.",
  "file.pdf.unreadable-picture": "Pictures that couldn't be read stayed out.",
  // The settings.
  "settings.title": "Settings",
  "settings.close": "Close the settings",
  "settings.closeShort": "Close",
  "settings.general": "General",
  "settings.canvas": "Canvas",
  "settings.tools": "Tools by hand",
  "settings.chat": "Chat",
  "settings.other": "Other agents and updates",
  "sharing.title": "On several computers",
  "sharing.intro":
    "Your materials, templates, recipes and prices are the same on each of your computers. Choose the same folder on every one, in Nextcloud, OneDrive or iCloud. Promptline itself sends nothing anywhere.",
  "sharing.choose": "Choose Folder…",
  "sharing.choose.title": "Folder for the shared library",
  "sharing.choose.button": "Share Here",
  "sharing.other": "Another Folder…",
  "sharing.now": "Compare Now",
  "sharing.show": "Show Folder",
  "sharing.leave": "Stop Sharing",
  "sharing.leave.ask": "Stop sharing the library on this computer?",
  "sharing.leave.detail":
    "Everything stays on this computer and in the folder. Changes no longer go from one to the other.",
  "sharing.state.off": "Not shared.",
  "sharing.state.waiting": "Being compared…",
  "sharing.state.ready": "The same as the folder, compared on {time}.",
  "sharing.state.missing":
    "The folder isn't there right now. Everything goes on here, and is compared once it is back.",
  "sharing.state.newer":
    "A newer Promptline wrote this folder. Update Promptline on this computer.",
  "sharing.state.refused":
    "The folder can't be read or written. Check that you may write there and that the disk has room.",
  "sharing.count.materials": "{count} materials changed",
  "sharing.count.templates": "{count} templates",
  "sharing.count.recipes": "{count} recipes",
  "sharing.count.settings": "{count} prices and values",
  "sharing.count.blanks": "{count} blanks",
  "sharing.count.stock": "{count} in stock",
  "sharing.count.orders": "{count} orders",
  "sharing.count.results": "{count} results",
  "sharing.shelf.materials": "Material",
  "sharing.shelf.templates": "Template",
  "sharing.shelf.recipes": "Recipe",
  "sharing.shelf.settings": "Setting",
  "sharing.shelf.blanks": "Blank",
  "sharing.shelf.stock": "Stock item",
  "sharing.shelf.orders": "Order",
  "sharing.shelf.results": "Result",
  "sharing.aside": "Earlier versions kept: {count}",
  "sharing.aside.hint":
    "Two computers changed the same thing before they compared. The later change holds; this is the other one.",
  "sharing.back": "Use this version",
  "sharing.forget": "Delete this version",
  "settings.theme": "Appearance",
  "settings.theme.system": "System",
  "settings.theme.light": "Light",
  "settings.theme.dark": "Dark",
  "settings.language": "Language",
  "settings.language.system": "System",
  "settings.gridShown": "Show the grid",
  "settings.gridSpacing": "Grid spacing",
  "settings.gridSpacing.auto": "By the zoom",
  "settings.snapping": "Snap to the grid",
  "settings.bedPhotoShown": "Show the photo or scan",
  "settings.bedFoundShown": "Show the material detection",
  "settings.nudge": "Arrow keys move by",
  "settings.bigNudge": "With Shift, by",
  "settings.copyOffset": "Copies lie beside by",
  "settings.uiScale": "Size of words and buttons",
  "settings.uiScale.hint":
    "The drawing keeps its own zoom. A small window takes them only as large as everything has its place.",
  "takes.uiScale": "Takes a size of the list, from 90 to 150 %.",
  "settings.sidebarWidth": "Width of the sidebar",
  "settings.copyOffset.hint":
    "Duplicates and pasted copies; 0 puts them in place.",
  "settings.claudeCommand": "Claude Code",
  "settings.claudeModel": "Model",
  "settings.claudeModel.hint":
    "The model that Claude Code works with in the chat; its default is the one of your plan.",
  "settings.claudeModel.default": "Default of Claude Code",
  "settings.claudeModel.auto": "Automatic",
  "settings.claudeModel.opus": "Opus",
  "settings.claudeModel.sonnet": "Sonnet",
  "settings.claudeModel.haiku": "Haiku",
  "settings.claudeCommand.hint":
    "The command that starts it, such as claude or the path of its program.",
  "settings.mcpPort": "Port of the MCP server",
  "settings.mcpPort.hint": "On this computer only; a restart takes it up.",
  "keys.title": "Pictures",
  "keys.hint":
    "The chat makes pictures with ChatGPT via Codex, or with a key of your own: with the OpenAI API, with Nano Banana of Google, or with both through OpenRouter, which you sign in to with a click; and 3D models of pictures online with fal.ai and a key of your own. The keychain of the system keeps the keys. Choose how pictures are made under the chat.",
  "keys.openai": "OpenAI API key",
  "keys.fal": "fal.ai API key, for 3D models online",
  "keys.saved": "Saved in the keychain",
  "keys.save": "Save",
  "keys.remove": "Remove",
  "keys.removeNamed": "Remove the key of {name}",
  "keys.empty": "Takes a key of 1 to 400 characters.",
  "keys.noKeychain": "This system has no keychain, so it keeps no key.",
  "keys.google": "Gemini API key of Google, for Nano Banana",
  "keys.openrouter": "OpenRouter key, for Nano Banana and GPT Image",
  "keys.signIn": "Sign in with OpenRouter",
  "keys.signInHint":
    "Opens OpenRouter in the browser; once you allow it there, Promptline gets a key of its own, which the keychain keeps.",
  "keys.signingIn": "Waiting for OpenRouter in the browser …",
  "keys.cancelled": "The sign-in at OpenRouter was cancelled.",
  "keys.timeout":
    "The sign-in at OpenRouter took longer than 10 minutes: sign in again.",
  "keys.failed":
    "OpenRouter gave no key: sign in again, or save a key of its page.",
  "keys.creditLeft": "Credit at OpenRouter: {left}",
  "keys.creditSpent": "This key spent {spent} at OpenRouter",
  "keys.addCredit": "Add credit",
  "keys.addCreditNamed": "Add credit on the page of OpenRouter",
  "openrouter.title": "Promptline and OpenRouter",
  "openrouter.signedIn":
    "Promptline is signed in to OpenRouter. You can close this tab and go back to Promptline.",
  "openrouter.notSignedIn":
    "Promptline isn't signed in to OpenRouter: {why} Sign in again in the settings of Promptline.",
  "keys.get": "Get a key",
  "keys.getNamed": "Get a key for {name} on the page of the provider",
  "keys.invalid":
    "The provider doesn't take this key: check it, and save it again.",
  "keys.budgetHint":
    "Limits what the pictures of your own keys cost in a month, in US dollars as the providers charge; empty for no limit. The chat shows what each job costs, by the prices of the providers on {date}.",
  "keys.spent": "This month: {spent}",
  "keys.spentBudget": "This month: {spent} of {budget}",
  "mcpClients.title": "MCP clients",
  "mcpClients.hint":
    "An agent outside the chat, such as Claude Code in a terminal, calls Promptline with a token of its own. Allow it here; once revoked, its token stops working.",
  "mcpClients.none": "No client allowed yet.",
  "mcpClients.name": "New client",
  "mcpClients.placeholder": "Claude Code in the terminal",
  "mcpClients.allow": "Allow",
  "mcpClients.revoke": "Revoke",
  "mcpClients.revokeNamed": "Revoke {name}: its token stops working",
  "mcpClients.detail": "Allowed {created} · last used {used}",
  "mcpClients.never": "never",
  "mcpClients.made": "The token of {name}, shown only this once:",
  "mcpClients.command": "Add Promptline to Claude Code in a terminal:",
  "mcpClients.copy": "Copy",
  "mcpClients.copied": "Copied",
  "mcpClients.noServer":
    "The MCP server didn't start, so no client can call it now.",
  "mcpClients.refused.name": "A client takes a name of 1 to 40 characters.",
  "mcpClients.refused.taken": "Another client has this name already.",
  "settings.checkForUpdates": "Look for updates",
  "takes.theme": "Takes system, light or dark.",
  "takes.language": "Takes system, English or German.",
  "takes.gridShown": "Takes on or off.",
  "takes.gridSpacing": "Takes by the zoom, or 0.1, 0.5, 1, 2, 5 or 10 mm.",
  "takes.snapping": "Takes on or off.",
  "takes.bedPhotoShown": "Takes on or off.",
  "takes.bedFoundShown": "Takes on or off.",
  "takes.nudge": "Takes a length from 0.01 to 1000 mm.",
  "takes.bigNudge": "Takes a length from 0.01 to 1000 mm.",
  "takes.copyOffset": "Takes a length from 0 to 1000 mm.",
  "takes.hourlyRate": "Takes an amount from 0 to 10000.",
  "takes.setupCost": "Takes an amount from 0 to 10000.",
  "takes.materialPrice": "Takes an amount from 0 to 10000.",
  "takes.margin": "Takes a markup from 0 to 1000 %.",
  "settings.pricing": "Prices",
  "settings.hourlyRate": "An hour of the machine",
  "settings.setupCost": "Setup of an order",
  "settings.materialPrice": "Material per m²",
  "settings.materialPrice.hint":
    "Of the box around the parts. The inspector reckons the price with nothing selected.",
  "settings.margin": "Markup",
  "settings.quote": "Quote",
  "settings.machineRate": "Machine rate",
  "settings.machineRate.hint":
    "An hour of a machine. The figures of the quote start empty, so that a quote never pretends to know them: it says which it needs.",
  "settings.labourRate": "Labour rate",
  "settings.labourRate.hint": "An hour of your own work.",
  "settings.jobMinutes": "Extra minutes per order",
  "settings.jobMinutes.hint":
    "Setting up, sanding and packing, once per order however many pieces.",
  "settings.quoteMargin": "Markup",
  "settings.vatRate": "VAT",
  "settings.vatRate.hint":
    "0 for a small business that charges none (§ 19 UStG), 19 for the standard rate in Germany.",
  "settings.currency": "Currency",
  "settings.currency.hint":
    "Of all prices and quotes, as ISO 4217 names it, such as EUR, CHF or USD. No amount is converted.",
  "takes.machineRate": "Takes an amount from 0 to 10000, or nothing.",
  "takes.labourRate": "Takes an amount from 0 to 10000, or nothing.",
  "takes.jobMinutes": "Takes whole minutes from 0 to 1440, or nothing.",
  "takes.quoteMargin": "Takes a markup from 0 to 1000 %, or nothing.",
  "takes.vatRate": "Takes a rate from 0 to 100 %, or nothing.",
  "takes.currency": "Takes a code of three letters, such as EUR.",
  "settings.machines": "Own machines",
  "takes.machines":
    "Takes up to 20 machines, each with a name and its sizes within their ranges.",
  "price.title": "Price",
  "price.quantity": "Quantity",
  "price.material": "Material",
  "price.laser": "Laser time",
  "price.setup": "Setup",
  "price.each": "Per piece",
  "price.total": "Total",
  // A project made on several devices: its steps, the offset between them, their
  // checks and their price (docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md).
  "price.device": "{device} time ({time})",
  "price.ink": "Ink of the O1",
  // The quote of a job: its sheet, its PDF and the figures of the business that it needs.
  "quote.menu": "Quote…",
  "quote.title": "Quote",
  "quote.hint":
    "What the design costs to make and what to charge for it, by the figures of the settings and the prices of the library of materials.",
  "quote.count": "Pieces",
  "quote.assemblyField": "Assembly per piece",
  "quote.assemblyHint":
    "Minutes of assembly and finishing of each piece; 0 where the customer assembles it.",
  "quote.fromGuide": "From the guide {guide}: {time}",
  "quote.date": "Date",
  "quote.plates": "Plates and machines",
  "quote.material": "Material: {name}",
  "quote.noMaterial": "No material chosen",
  "quote.sheets": "Parts {mm} mm thick, at the price of this material",
  "quote.useSheet": "{share} of a sheet ({size})",
  "quote.useM2": "{area} m² ({size})",
  "quote.usePiece": "{count} × blank",
  "quote.laser": "Laser",
  "quote.perPiece": "One piece",
  "quote.materials": "Material",
  "quote.machines": "Machine time",
  "quote.assembly": "Assembly",
  "quote.minutes": "{minutes} min",
  "quote.pieceCost": "Cost of a piece",
  "quote.setup": "Extra work once per order",
  "quote.totals": "Price",
  "quote.one": "1 piece",
  "quote.many": "{count} pieces",
  "quote.costs": "Costs",
  "quote.margin": "Markup ({rate} %)",
  "quote.net": "Net",
  "quote.vat": "VAT ({rate} %)",
  "quote.gross": "Total incl. VAT",
  "quote.total": "Total",
  "quote.each": "Per piece",
  "quote.ruleMaterial":
    "Material: the rectangle around the parts of each plate, with {margin} mm all round for the cut edge. Priced by the sheet, it counts its share of a sheet, at most a whole one where the parts fit on one; priced by the piece, one blank for each outline traced or scanned.",
  "quote.ruleTime":
    "Times as Promptline reckons them from the design; xTool Studio may say a little more or less.",
  "quote.smallBusiness": "No VAT is charged: small business under § 19 UStG.",
  "quote.noVat": "No VAT is charged.",
  "quote.needs": "The quote still needs:",
  "quote.need.parts": "a design with a part that a machine makes",
  "quote.need.material": "a material for the drawing, chosen in Materials",
  "quote.need.materialPrice":
    "the price of {material} in the library of materials",
  "quote.need.machineRate": "the machine rate in the settings, under Quote",
  "quote.need.labourRate": "the labour rate in the settings, under Quote",
  "quote.need.jobMinutes":
    "the extra minutes per order in the settings, under Quote (0 for none)",
  "quote.need.quoteMargin":
    "the markup in the settings, under Quote (0 for none)",
  "quote.need.vatRate":
    "the VAT in the settings, under Quote: 0 for a small business, else such as 19",
  "quote.pdf": "Save as PDF…",
  "quote.saved": "Saved as {name}.",
  "quote.notSaved":
    "The PDF couldn't be saved. If it is open in another program, close it there and save again. ({why})",
  "quote.close": "Close",
  "quote.failed":
    "The quote couldn't be reckoned. Change a field to try again; Report a Problem… says what went wrong.",
  "quote.pdfFailed": "The PDF couldn't be made. Try again.",
  "quote.wait": "Reckoning…",
  "order.fileTooLarge": "{file} is too large for a list.",
  "order.fileTooLargeDetail":
    "A list of names or orders has at most 1 MB, which is tens of thousands of rows. Save it from your spreadsheet as CSV, without pictures.",
  "order.timeDevices": "Time",
  "steps.title": "Steps",
  "steps.print": "{device} prints",
  "steps.cut": "{device} cuts",
  "steps.engrave": "{device} engraves",
  "steps.score": "{device} scores",
  "steps.noDevice": "no device",
  "steps.pass": "pass {at}",
  "steps.plate": "plate {at}",
  "steps.open": "Open in xTool Studio: only the job of the {device}",
  "steps.alignMarks":
    "Find the three marks that the O1 printed where the print lies in the {device}, and lay the cut lines onto it",
  "steps.done": "Done",
  "steps.doneHint": "Tick it once the {device} made it",
  "steps.state.open": "open",
  "steps.state.opened": "opened in xTool",
  "steps.state.done": "done",
  "steps.next": "Next: {device}",
  "steps.allDone": "All steps done",
  "steps.cutter": "The device that cuts the print",
  "steps.mat": "The mat of the C1",
  "steps.mat.adhesive-12": "adhesive mat 12″",
  "steps.mat.electrostatic": "electrostatic mat",
  "steps.offset": "Offset {pair}: X {x}, Y {y} mm",
  "steps.measure": "Measure the offset {pair}",
  "steps.waitConfirm":
    "Step {before} isn't done yet: its material goes through the {device} first. Open step {at} anyway?",
  "steps.anyway": "Open Anyway",
  "steps.waitDetail":
    "Opened first, its job lands on material that the step before hasn't made yet.",
  "steps.cancel": "Cancel",
  "offset.menu": "Measure the Offset between Devices…",
  "words.device-offset":
    "offset, calibrate, align, print and cut, O1, X1, C1, steps",
  "offset.title": "Offset between Devices",
  "offset.pair": "Devices",
  "offset.value": "X {x} mm, Y {y} mm",
  "offset.kept":
    "Kept: {value}. The jobs of the {device} after a print move by it.",
  "offset.none":
    "Not measured yet: the jobs after a print stay where the drawing has them.",
  "offset.step1":
    "The O1 prints two scales of numbered line groups and three crosses on paper or card, on its large board.",
  "offset.openPrint": "Open the Print in xTool Studio",
  "offset.step2.x1":
    "Lay the print into the X1 as you will lay your prints. The X1 scores a line beside each printed one and a cross on each printed cross.",
  "offset.step2.c1":
    "Lay the print on the mat of the C1 as you will lay your prints. The C1 cuts a line into the top layer beside each printed one and a cross on each printed cross.",
  "offset.openCut": "Open the Lines of the {device} in xTool Studio",
  "offset.step3":
    "Enter the number of the line group with the greatest overlap, in X and in Y.",
  "offset.x": "Group in X",
  "offset.y": "Group in Y",
  "offset.range": "Enter an integer between 1 and {max}.",
  "offset.keep": "Keep",
  "offset.forget": "Forget",
  "offset.close": "Close",
  "offset.keptNow": "Kept: {value}.",
  "offset.again": "A second test starts from it and makes it finer.",
  "offset.edge":
    "A group at the end matched: the offset may be larger still. Make the test again; it starts from the offset kept.",
  "offset.forgotten": "The offset is forgotten.",
  "offset.opened": "Opened in xTool Studio: {name}.",
  "offset.notOpened": "The test didn't open in xTool Studio: {reason}",
  "offset.printFile": "Offset test {pair} – print",
  "offset.cutFile": "Offset test {pair} – lines",
  "laser.deviceOffset": "Offset to the X1 or C1",
  "laser.tipDeviceOffset":
    "Measure once where the X1 or the C1 cuts a print of the O1",
  "laser.deviceOffsetHint":
    "The O1 prints a test of two scales, the X1 or the C1 makes its lines beside them, and you enter the line groups that overlap best. Promptline keeps the offset and moves the jobs after a print by it. The tests open in xTool Studio; Promptline starts no job.",
  "settings.colorInkPrice": "A bottle of colour ink",
  "settings.colorInkPrice.hint":
    "Of 125 ml, as xTool Studio counts the ink of the O1.",
  "settings.whiteInkPrice": "A bottle of rigid white ink",
  "settings.whiteInkPrice.hint":
    "Of 290 ml, as xTool Studio counts the ink of the O1.",
  "settings.flexibleWhiteInkPrice": "A bottle of flexible white ink",
  "settings.varnishInkPrice": "A bottle of varnish",
  "takes.colorInkPrice": "Takes an amount from 0 to 10000.",
  "takes.whiteInkPrice": "Takes an amount from 0 to 10000.",
  "takes.flexibleWhiteInkPrice": "Takes an amount from 0 to 10000.",
  "takes.varnishInkPrice": "Takes an amount from 0 to 10000.",
  "takes.deviceOffsets":
    "Takes offsets of at most 20 mm, by their pair of devices.",
  "settings.deviceOffsets": "Offsets between devices",
  "check.print-height":
    "{count} {count:step|steps} of the {machine} {count:cuts|cut} a print of the O1 higher than {size} mm: xTool Studio warns, as the laser head may touch it.",
  "check.print-limit":
    "{count} {count:step|steps} of the {machine} {count:cuts|cut} a print of the O1 higher than {size} mm, which xTool Studio refuses: print fewer layers.",
  "check.too-thick":
    "{count} {count:step|steps} of the {machine} {count:takes|take} material thicker than the {size} mm it takes.",
  "check.vinyl-laser":
    "{count} {count:object is|objects are} vinyl on a plate that the {machine} cuts. Vinyl is PVC, which gives off chlorine under a laser: cut it on the C1.",
  "check.unsafe-material":
    "The material {material} is none for a laser: it gives off toxic gas, eats the machine or catches fire. Take another material, or cut it on the C1.",
  "check.step-order":
    "{count} {count:step was|steps were} opened or done before the step that {count:its|their} material goes through first.",
  "check.other-sheet":
    "{count} {count:part is|parts are} {size} mm thick, but the layer {layer} cuts {count:it|them} by the values for another thickness. Give {count:it|them} a layer of {count:its|their} own with values for {size} mm.",
  "takes.sidebarWidth":
    "Takes 260 to 1600 pixels; drag the left edge of the sidebar.",
  "takes.claudeCommand": "Takes a command without quotes, such as claude.",
  "takes.claudeModel": "Takes a model of the list.",
  "takes.chatAgent": "Takes Claude or ChatGPT.",
  "palette.title": "Commands and chat",
  "file.updates": "Check for Updates…",
  "file.reportProblem": "Report a Problem…",
  "canvas.tabbed": "{name} selected, {at} of {of}",
  "problem.title": "Report a Problem",
  "problem.intro":
    "Promptline keeps its last errors on this computer only. The report below holds no paths, names of files, addresses or serial numbers: read it, copy it, and paste it into a new issue on GitHub with what you did.",
  "problem.reading": "Reading the errors…",
  "problem.copy": "Copy",
  "problem.issue": "Copy and Open GitHub",
  "problem.copied": "Copied. Paste it into the issue.",
  "update.title": "Update",
  "update.available": "Promptline {version} is ready to download.",
  "update.button": "Update",
  "update.download": "Download and install",
  "update.downloading": "Downloading… {percent} % of {total}",
  "update.ready":
    "Promptline {version} is installed. Restart to use it; otherwise it starts with the next launch.",
  "update.restart": "Restart now",
  "update.later": "Later",
  "update.checking": "Looking for updates…",
  "update.current": "Promptline {version} is the newest version.",
  "update.error": "The update didn't work: {message}",
  "update.page": "Open the download page",
  "update.notes": "What's new",
  "update.close": "Close",
  "update.off": "Only an installed Promptline updates itself.",
  "chat.quick": "Quick actions",
  "palette.placeholder": "Find a command, or ask the chat…",
  "palette.ask": "Ask the chat: “{prompt}”",
  "palette.none": "Nothing found.",
  "palette.kind.ask": "Chat",
  "palette.kind.recipe": "Recipe",
  "palette.panel.chat": "Show the Chat",
  "palette.panel.layers": "Show the Layers",
  "palette.panel.inspector": "Show the Inspector",
  "palette.panel.history": "Show the History",
  "palette.panel.features": "Show the Features",
  // The search of commands, the + menu and More … of the inspector.
  "palette.search": "Find a command ({keys})",
  "palette.searchLabel": "Find a command",
  "task.add": "Add",
  "task.make": "Make",
  "task.arrange": "Arrange",
  "task.shape": "Shape",
  "task.picture": "Picture",
  "task.laser": "Laser",
  "task.edit": "Edit",
  "task.view": "View",
  "task.file": "File",
  "inspector.moreActions": "More…",
  "inspector.moreHint": "Everything else for the selection, by task",
  "inspector.engraving": "Engraving",
  "hint.engraving":
    "How the laser engraves the picture: as it came, in greys, or in dots of black and white",
  "hint.stamp":
    "A rubber stamp of the selection: mirrored, the rest engraved away, and cut out",
  "hint.group": "Keep the selected objects together as one group",
  "hint.ungroup": "Take the group apart into its objects",
  "hint.join": "Join the open paths whose ends meet into one path",
  "add.search": "Search",
  "add.none": "Nothing fits “{query}”.",
  "command.sticker": "Sticker from the Selection",
  "command.lettersStencil": "Bridges for Letters",
  "command.lettersWeld": "Join Letters",
  "command.fitsPlace": "Place More Copies",
  "command.repeatGrid": "Repeat as a Grid",
  "command.repeatCircle": "Repeat in a Circle",
  "command.contourOut": "Offset Outside",
  "command.contourIn": "Offset Inside",
  "command.along": "Text Along a Curve",
  "command.arcFrom": "Take a Radius for the Text",
  "command.textAlign": "Lines of Text: {name}",
  "command.work": "What the Machine Does: {name}",
  "command.workLayer": "Show the Layer of the Selection",
  "command.engraveAs": "Engrave as {name}",
  "command.rasterReset": "Reset the Adjustments",
  "command.tool": "Tool: {name}",
  "words.polygon": "hexagon, triangle, pentagon, octagon",
  "words.tag": "keychain, key ring, label",
  "words.coaster": "beer mat, round",
  "words.qr-code": "code, link, url, web address, wifi, contact",
  "words.barcode": "EAN, Code 128, DataMatrix, article number",
  "words.cake-topper": "cake, name, wedding",
  "words.finger-box": "box, case, crate, joints",
  "words.mechanism":
    "hinge, pin hinge, latch, bolt, lock, number lock, combination lock, code, discs",
  "words.living-hinge": "bend, flex, radius, kerf bending, curve, round",
  "words.stretch":
    "lengthen, shorten, longer, shorter, stake, rod, stick, extend, cake topper",
  "words.keep-slots":
    "scale, resize, bigger, smaller, slots, tabs, kit, plane, thickness",
  "words.assemble":
    "assemble, put together, joints, 3D, build, fit, slots, tabs, fingers",
  "words.hinge": "flex, living hinge, bend wood",
  "words.puzzle": "jigsaw, pieces",
  "words.gear": "cog, gear wheel, teeth",
  "words.dovetail": "joint, interlock",
  "words.tslot": "t-nut, screw, nut, bolt",
  "words.slot": "elongated hole, strap, screw",
  "words.card": "greeting card, folded card, invitation",
  "words.folding-box": "carton, gift box, packaging",
  "words.test-grid": "power, speed, settings, test",
  "words.kerf-test": "kerf, fit, tolerance, gap",
  "words.apply-kerf": "kerf, fit, tolerance, measured, joints, finger joints",
  "words.registration": "print and cut, marks, camera",
  "words.icon": "symbol, clipart, heart, tree",
  "words.template": "my designs, saved, pattern",
  "words.import": "picture, photo, image, file, svg, dxf",
  "words.series": "names, list, personalise, batch, csv",
  "words.stamp": "rubber stamp, mirrored",
  "words.inlay": "marquetry, insert, pocket",
  "words.split":
    "too large, larger than the bed, divide, tile, seam, joint, puzzle, dovetail, sign, panel",
  "words.sticker": "label, print and cut",
  "words.weeding": "vinyl, weed, plotter",
  "words.letters-stencil": "stencil, bridges, islands",
  "words.letters-weld": "weld, script, join letters",
  "words.dimension": "dimensions, measure, size lines",
  "words.fits": "fill, copies, how many fit",
  "words.nest": "nest, pack, arrange, place parts",
  "words.repeat-grid": "array, grid, copies, rows, columns",
  "words.repeat-circle": "circular array, around, copies",
  "words.follow": "attach, stick to a side",
  "words.centre": "center, middle",
  "words.align": "align, line up, distribute",
  "words.space": "gap, spacing, distance",
  "words.order": "layer order, front, back",
  "words.flip": "mirror, flip",
  "words.contour": "offset, contour, outline, border",
  "words.round": "fillet, rounded corners, radius",
  "words.along": "text on path, curve, arc, bend",
  "words.outline-stroke": "stroke to path, expand",
  "words.boolean": "combine, merge, cut out",
  "words.edit-points": "nodes, points",
  "words.join": "close path, connect",
  "words.exact": "circle, round, straight, ring, oval, trace, true",
  "words.nameInDesign":
    "family name, lettering, sign, swap, change, template, surname",
  "words.namesList":
    "names, list, several, csv, table, cake topper, bauble, sign, orders",
  "words.engrave": "dither, raster, grey",
  "words.vectorize": "vector, trace, outline, svg",
  "words.layered": "layers, stack, 3d, shadow box",
  "words.background": "cut out, transparent",
  "words.depth": "depth map, relief, 3d",
  "words.crop": "trim, cut",
  "words.work": "process, cut out, laser, operation",
  "words.workValues": "power, speed, material, settings",
  "words.helper": "construction line, guide",
  "words.reserved": "keep free, clamp, avoid",
  "words.cut-order": "sequence, optimise",
  "words.devices": "laser, X1, C1, camera, machine",
  "words.materials": "material, library, wood, acrylic",
  "words.solidcraft":
    "3D, SolidCraft, CAD, assembly, assemble, model, hinge, mechanism",
  "words.model3d": "3D, model, turn, rotate, exploded, apart, assembly",
  "words.crystal3d":
    "crystal, K9, glass, inside, inner engraving, subsurface, point cloud, PLY, 3D, UV",
  "words.prepare-order": "order, csv, plates, quantity",
  "words.quote":
    "price, cost, charge, offer, calculation, estimate, invoice, VAT",
  "words.duplicate": "copy",
  "words.delete": "remove, erase",
  "words.refer": "chat, reference",
  "words.tool": "draw",
  "words.zoom": "zoom, fit",
  "words.material-view": "preview, wood look",
  "words.live-view": "live view, camera, video, stream, webcam",
  "words.bed-photo":
    "photo, scan, camera, background, bed, material detection, material found, zone, hide, remove",
  "words.export": "svg, dxf, png",
  "words.xtool": "xTool Studio, xcs",
  "words.phone": "smartphone, mobile, photo",
  "words.dictate": "voice, speech, microphone, speak, talk",
  "words.chatFind": "find, search, chat, message, jump",
  "words.chatMedia":
    "gallery, images, photos, pdf, guide, downloads, files, chat",
  "words.settings": "preferences, options",
  "words.shortcuts": "keys, hotkeys",
  "words.report-problem": "bug, error, help",
  "add.codes": "Codes & text",
  "add.build": "Construction",
  "add.test": "Tests",
  "add.insert": "Insert",
  "quick.vector": "Turn into vectors",
  "quick.vector.prompt": "Turn this picture into vectors.",
  "quick.vectorCut": "Vectors for cutting",
  "quick.vectorCut.prompt": "Turn this picture into vectors for cutting.",
  "quick.background": "Remove the background",
  "quick.background.prompt": "Remove the background of this picture.",
  "quick.engrave": "Optimise for engraving",
  "quick.engrave.prompt":
    "Optimise this picture for engraving on the material of the layers.",
  "quick.cartoon": "As a cartoon",
  "quick.cartoon.prompt":
    "Make a cartoon of this picture, with clear outlines, and put it in place of the picture.",
  "quick.sticker": "Make a sticker",
  "quick.sticker.prompt":
    "Make a sticker of this picture: background away, a cut contour around it and registration marks.",
  "quick.arc": "Bend the text",
  "quick.arc.prompt": "Bend this text into an arc that fits the drawing.",
  "quick.series": "Series of names",
  "quick.series.prompt":
    "Make a series of this design for a list of names; ask me for the names.",
  "quick.font": "Choose a fitting font",
  "quick.font.prompt":
    "Choose a font that fits this text and the drawing, and set it.",
  "quick.round": "Round the corners",
  "quick.round.prompt": "Round the corners of this shape by 2 mm.",
  "quick.split": "Split into pieces",
  "quick.split.prompt":
    "A part is larger than my machine takes: split it into pieces that join, the seams where they hurt least.",
  "quick.contour": "Contour 2 mm outside",
  "quick.contour.prompt": "Add a contour 2 mm outside this shape, to cut.",
  "quick.dimensions": "Add dimensions",
  "quick.dimensions.prompt": "Add dimension lines to this.",
  "quick.distribute": "Distribute evenly",
  "quick.distribute.prompt": "Distribute these objects evenly and align them.",
  "quick.union": "Unite",
  "quick.union.prompt": "Unite these shapes into one.",
  "quick.nest": "Nest them",
  "quick.nest.prompt": "Nest these parts tightly on the artboard.",
  "quick.check": "Check for the laser",
  "quick.check.prompt":
    "Check the drawing for the laser and fix what is wrong.",
  "quick.mirror": "Mirror (engraved from behind)",
  "quick.mirror.prompt": "Mirror it, it is engraved from behind.",
  "quick.nestAll": "Nest on the sheet",
  "quick.nestAll.prompt": "Nest all parts tightly on the artboard.",
  "quick.price": "Price of 10 pieces",
  "quick.price.prompt": "What does this cost for 10 pieces?",
  "start.title": "What do you want to make?",
  "start.chat": "Describe it in the chat, and it draws it on the artboard",
  "start.withChat": "With the chat",
  "start.material": "What lies in the laser?",
  "start.materialNone": "Choose later",
  "start.atOnce": "At once, without the chat",
  "start.recipes": "Your recipes",
  "start.recent": "Opened last",
  "start.sample": "Open the sample project",
  "start.blank": "Start empty",
  "start.idea.plate": "Name plate",
  "start.idea.plate.hint": "Engraved, with an ornament",
  "start.idea.plate.prompt":
    "Draw a name plate of 200 × 80 mm with rounded corners, a frame of leaves and the name “The Miller Family” in the middle, to engrave, with the outline to cut.",
  "start.idea.coaster": "Coasters",
  "start.idea.coaster.hint": "A set of four, patterned",
  "start.idea.coaster.prompt":
    "Make a set of four round coasters of 95 mm, each with its own geometric pattern to engrave, nested on the artboard.",
  "start.idea.sticker": "Sticker from a photo",
  "start.idea.sticker.hint": "Choose a photo first",
  "start.idea.sticker.prompt":
    "Make a sticker of this photo: background away, a cut contour 2 mm around it and registration marks.",
  "start.idea.series": "Key rings",
  "start.idea.series.hint": "One for each name",
  "start.idea.series.prompt":
    "Design a key ring with a name and a hole, and make a series of it for names that you ask me for.",
  "start.idea.organizer": "Drawer organizer",
  "start.idea.organizer.hint": "Boards with joints",
  "start.idea.organizer.prompt":
    "A drawer organizer of 300 × 200 × 50 mm outside from my material: a long compartment for pens at the front and four smaller ones behind it, its boards with finger joints, nested on the artboard.",
  "start.idea.ornament": "Christmas ornament",
  "start.idea.ornament.hint": "Filigree, to hang",
  "start.idea.ornament.prompt":
    "Draw a filigree Christmas star of 90 mm to cut from plywood, with a hole to hang it and a small engraved year in the middle.",
  "recipe.save": "Save as a recipe",
  "recipe.title": "Save a recipe",
  "recipe.name": "Name",
  "recipe.following": "With the messages after it",
  "recipe.hint":
    "Words in braces, such as {Name}, are asked for each time the recipe runs.",
  "recipe.cancel": "Cancel",
  "recipe.saveButton": "Save",
  "recipe.run": "Run the recipe",
  "recipe.values": "Values of the recipe",
  "recipe.delete": "Delete the recipe {name}",
  "recipe.deleteDetail": "Its messages go for good.",
  "recipe.saved": "Saved the recipe “{name}”.",
  "recipe.stopped":
    "The recipe ends here, as its last message didn't come to an end. Messages not sent: {count}.",
  "chat.review":
    "Promptline's check found {count} new {count:problem; the assistant fixes it, or leaves it where it is meant so|problems; the assistant fixes them or leaves what is meant so}.",
  "settings.webAccess": "Assistant uses the web",
  "settings.webAccess.hint":
    "It searches the web and reads pages where you ask it to, or where a fact decides the design. Never your home network",
  "takes.webAccess": "Takes on or off.",
  "settings.selfCheck": "Assistant checks its work",
  "settings.selfCheck.hint":
    "After a turn that changed the drawing, Promptline checks it for the machine and lets the assistant fix new problems once.",
  "takes.selfCheck": "Takes on or off.",
  "settings.limitResume": "Go on after a limit",
  "settings.limitResume.hint":
    "When the 5-hour or weekly limit of your plan stops a task, the chat goes on with it by itself once the limit starts anew, with a countdown that you can cancel.",
  "takes.limitResume": "Takes on or off.",
  "settings.limitSwitch": "Switch agents at a limit",
  "settings.limitSwitch.hint":
    "When a limit stops a task, the other agent takes over at once, where it is set up and has quota left: Claude Code for Codex, or Codex for Claude Code.",
  "takes.limitSwitch": "Takes on or off.",
  "takes.codexModel": "Takes a model of Codex.",
  "takes.pictureModel":
    "Takes ChatGPT, the OpenAI API, Nano Banana 3 or Pro, Nano Banana or GPT Image through OpenRouter, or none.",
  "takes.pictureBudget": "Takes an amount from 0 to 10000 dollars, or nothing.",
  "settings.pictureBudget": "Budget of pictures a month",
  "takes.pictureStyle": "Takes one style of the list, or none.",
  "takes.pictureClear": "Takes on or off.",
  "takes.chatEffort": "Takes fast, balanced or thorough.",
  "settings.chatEffort": "Chat pace",
  "chat.effort": "Pace of the chat: how long the model thinks before each step",
  "chat.effortLow": "Fast",
  "chat.effortMedium": "Balanced",
  "chat.effortHigh": "Thorough",
  "settings.chatAgent": "Chat model",
  "settings.codexModel": "Model of ChatGPT",
  "settings.pictureModel": "Picture model",
  "settings.pictureStyle": "Picture style",
  "settings.pictureClear": "Pictures without a background",
  "chat.model": "Chat model",
  "chat.pictureModel": "Picture model",
  "chat.claude": "Claude",
  "chat.chatgpt": "ChatGPT",
  "chat.claudeDefault": "Claude · default",
  "chat.chatgptDefault": "ChatGPT · default",
  "chat.noCodex": "ChatGPT · needs the Codex app",
  "chat.pictureChatgpt": "ChatGPT · gpt-image-2",
  "chat.pictureOpenai": "OpenAI API · own key",
  "chat.pictureOff": "No pictures",
  "chat.pictureNanoBanana3": "Nano Banana 3 · own key · ≈ {price} each",
  "chat.pictureNanoBananaPro": "Nano Banana Pro · own key · ≈ {price} each",
  "chat.pictureOpenRouterNanoBanana3":
    "Nano Banana 3 · OpenRouter · ≈ {price} each",
  "chat.pictureOpenRouterNanoBananaPro":
    "Nano Banana Pro · OpenRouter · ≈ {price} each",
  "chat.pictureOpenRouterGpt": "GPT Image 2.6 · OpenRouter",
  "chat.pictureCredit": "{left} of credit is left at OpenRouter.",
  "chat.pictureJobEstimate": "≈ {cost}",
  "pictures.usd": "{sign}{whole}.{part}",
  "pictures.charged": "charged to your key",
  "chat.pictureCost": "The pictures cost {cost}; {spent} this month so far.",
  "chat.pictureCostBudget":
    "The pictures cost {cost}; {spent} of the budget of {budget} this month so far.",
  "pictures.budget":
    "The budget of pictures for this month is reached: {spent} of {budget} spent. It can be raised in the settings, under Pictures; else the next month starts anew.",
  "chat.thinkingCodex": "Codex is working…",
  "chat.noCodexApp":
    "ChatGPT in the chat needs Codex of OpenAI, signed in with ChatGPT; choose Claude meanwhile.",
  "atomm.signIn": "Promptline – sign in at Atomm to download its projects",
  "pictures.off":
    "Pictures are off in the chat; choose a picture model under the chat.",
  "takes.mcpPort":
    "Takes a port from 1024 to 65535, but none of the few that no client opens, such as 6000.",
  "takes.checkForUpdates": "Takes on or off.",
  "settings.startMachine": "Machine of new documents",
  "settings.welcomed": "Setup of the first start done",
  "takes.startMachine": "Takes the id of a machine, such as x1.",
  "takes.welcomed": "Takes on or off.",
  "settings.laser": "Laser modules of the X1",
  "settings.cutModule": "Cut with",
  "settings.scoreModule": "Score with",
  "settings.engraveModule": "Engrave with",
  "settings.engraveModule.hint":
    "The open drawing takes a module at once, with the values of its material for it where Promptline knows them; a layer may choose another in the layers panel.",
  "settings.bedCell": "Cell of the bed",
  "settings.bedCell.hint":
    "How wide a cell of your honeycomb is, or the space between two slats, measured with a ruler. The check then names parts that fall through it and holds them with tabs. Empty: it doesn't look for them.",
  "takes.bedCell": "Takes 1 to 200 mm, or nothing.",
  "takes.cutModule": "Takes a module of the X1, such as 55@co2.",
  "takes.scoreModule": "Takes a module of the X1, such as 55@co2.",
  "takes.engraveModule": "Takes a module of the X1, such as 20@blue.",
  "layers.moduleOf": "The laser module that runs {name}",
  "layers.moduleHint":
    "The module of the X1 that runs the layer; the settings choose one for each process.",
  "layers.unsuitedModule": "{module} (not for this material in xTool Studio)",
  "chat.tool.set_laser_modules": "Choose laser modules",
  "setup.title": "Welcome to Promptline",
  "setup.intro":
    "Everything is set to start; change what doesn't fit. You find it all again in the settings.",
  "setup.step.describe": "Describe it",
  "setup.step.describe.hint":
    "Say in the chat what you want to make, or draw it yourself.",
  "setup.step.check": "Check it",
  "setup.step.check.hint":
    "Promptline looks for what goes wrong on your machine.",
  "setup.step.make": "Make it",
  "setup.step.make.hint":
    "It opens in xTool Studio with the settings of each layer.",
  "setup.machine": "Your machine",
  "setup.material": "Material in it",
  "setup.material.hint":
    "Gives every layer of this drawing its power and speed. Each new drawing asks again, as another sheet may lie there.",
  "setup.machine.x1": "laser",
  "setup.machine.c1": "cutter",
  "setup.machine.o1": "printer, large board",
  "setup.machine.o1-small": "printer, small board",
  "setup.machine.o1-rotary": "printer, round a cup",
  "machine.o1": "xTool O1 · large board",
  "machine.o1-small": "xTool O1 · small board",
  "machine.o1-rotary": "xTool O1 · rotary",
  "setup.chat": "The chat",
  "setup.claude": "Claude Code",
  "setup.claude.checking": "Checking…",
  "setup.claude.ready": "Ready",
  "setup.claude.signed-out": "Installed, but not signed in with your plan yet",
  "setup.claude.missing":
    "Not installed yet. It comes from Anthropic and needs a paid plan of Claude",
  "setup.claude.outdated": "An old version; the chat may miss functions",
  "setup.claude.install": "Install…",
  "setup.claude.sign-in": "Sign In…",
  "setup.claude.update": "Update…",
  "setup.claude.byHand":
    "No terminal opened. Follow code.claude.com/docs/en/setup, then sign in with: claude auth login",
  "setup.waiting":
    "Go on in the terminal that opened, and in your browser. This turns to Ready by itself",
  "setup.codex": "ChatGPT through Codex",
  "setup.codex.checking": "Checking…",
  "setup.codex.ready": "Ready",
  "setup.codex.signed-out": "Installed, but not signed in with your ChatGPT",
  "setup.codex.install": "How to Install",
  "setup.codex.sign-in": "Sign In…",
  "setup.codex.byHand":
    "No terminal opened. Sign in in a terminal with: codex login",
  "setup.codex.missing":
    "Not installed; optional, for ChatGPT in the chat and for pictures",
  "setup.chat.hint": "The chat needs one of them; Claude Code is the default.",
  "setup.device": "Your X1 or C1",
  "setup.device.hint":
    "Optional: paired, Promptline takes photos of the bed and measures the height of the material. It works without too.",
  "setup.terminal.install":
    "Promptline runs the installer of {agent} from its maker, then its sign-in in your browser.",
  "setup.terminal.update": "Promptline updates {agent}.",
  "setup.terminal.signIn":
    "Promptline starts the sign-in of {agent}, which goes on in your browser.",
  "setup.terminal.failed":
    "{agent} isn't there. Read above what went wrong, or install it by hand: code.claude.com/docs/en/setup",
  "setup.terminal.close": "Go back to Promptline. Enter closes this window.",
  "setup.recheck": "Check again",
  "setup.pair": "Pair a device…",
  "setup.start": "Get started",
  "setup.again": "Setup of the first start…",
  // The user's library of materials: the sheet, the picker and the presets of a layer.
  "chat.tool.list_materials": "List the materials",
  "chat.tool.add_material": "Add a material",
  "chat.tool.update_material": "Change a material",
  "chat.tool.remove_material": "Delete a material",
  "chat.tool.restore_materials": "Restore the materials",
  "chat.tool.save_preset": "Save a preset",
  "chat.tool.apply_preset": "Apply a preset",
  "chat.tool.rename_preset": "Rename a preset",
  "chat.tool.add_material_sample": "Keep an example photo",
  "materials.menu": "Materials…",
  "materials.edit": "Edit Materials…",
  "materials.unknown": "{name} (not in the library)",
  "materials.title": "Materials",
  "materials.list": "The materials of the library",
  "materials.new": "New Material",
  "materials.newName": "New material",
  "materials.delete": "Delete",
  "materials.deleted": "Deleted from Promptline's",
  "materials.bringBack": "Bring {name} back",
  "materials.restore": "Restore Defaults",
  "materials.restoreAsk": "Restore Promptline's materials?",
  "materials.restoreDetail":
    "Those you deleted come back, and those you changed are as they came, without their presets and example photos. Your own materials stay.",
  "materials.deleteAsk": "Delete “{name}”?",
  "materials.deleteOwn":
    "Its presets and example photos go with it. Drawings that use it keep their values.",
  "materials.deleteBuiltIn":
    "The list below the materials brings it back. Drawings that use it keep their values.",
  "materials.done": "Done",
  "materials.name": "Name",
  "materials.thickness": "Thickness",
  "materials.kerf": "Kerf",
  "materials.kerfHint":
    "The width that the laser burns away where it cuts, which layers to cut take; empty for none. It counts for each laser module without a kerf of its own below",
  "materials.kerfs": "Kerf of each laser module",
  "materials.kerfsHint":
    "Each module burns away another width: a kerf test cut with it tells it. An empty field takes the kerf above, and 0 makes up for none.",
  "materials.kerfOf": "The kerf of the {module} in mm",
  "materials.kerfAsAbove": "as above",
  "materials.origin.built-in": "From Promptline",
  "materials.origin.edited": "From Promptline, changed",
  "materials.origin.own": "Your own",
  "materials.groupOwn": "Your materials",
  "materials.processHint":
    "The standard values of the process, and your presets. Empty values: the material has none for this process.",
  "materials.power": "Power",
  "materials.speed": "Speed",
  "materials.passes": "Passes",
  "materials.valueOf": "{value} of {preset}",
  "materials.addPreset": "Add Preset",
  "materials.newPreset": "Preset {number}",
  "materials.presetName": "Name of the preset",
  "materials.deletePreset": "Delete {name}",
  "materials.samples": "Example Photos",
  "materials.samplesHint":
    "The recognition of a photo of the bed compares with them, so that it suggests this material.",
  "materials.fromBed": "From Bed Photo",
  "materials.fromBedHint":
    "Keeps the selection on the photo of the bed, else the material found on it, else the whole photo",
  "materials.noBed": "Take a photo of the bed with the X1 first",
  "materials.fromFile": "From Picture…",
  "materials.fromFileHint":
    "Keeps the middle of a photo of the material, PNG, JPEG or WebP; one of the bed under the fill light tells it best",
  "materials.noSamples": "No example photos yet.",
  "materials.sampleBed": "Bed photo of {date}",
  "materials.sampleFile": "Picture of {date}",
  "materials.deleteSample": "Delete this example photo",
  "materials.refused.name": "Give the material a name.",
  "materials.refused.thickness": "The thickness is above 0 and at most 60 mm.",
  "materials.refused.kerf": "The kerf is 0 to 2 mm.",
  "materials.refused.price":
    "A price is an amount above 0, and a sheet has a width and a height of 1 to 10000 mm.",
  "materials.refused.priceFor":
    "Choose what the price is for: a sheet, a m² or a piece.",
  "materials.price": "Price",
  "materials.priceHint":
    "What you pay for it, which the quote reckons with: a sheet of its size, a m², or a piece such as a blank.",
  "materials.pricePer.none": "No price",
  "materials.pricePer.sheet": "Per sheet",
  "materials.pricePer.m2": "Per m²",
  "materials.pricePer.piece": "Per piece",
  "materials.priceSheet": "Sheet",
  "materials.priceFor": "What the price is for",
  "materials.priceWidth": "Width of the sheet",
  "materials.priceHeight": "Height of the sheet",
  "materials.refused.presetName":
    "Give each preset of a process a name of its own, other than Standard.",
  "presets.of": "Preset of {name}",
  "presets.hint":
    "The values of the material for this process, and your own presets: a choice sets the power, the speed and the passes",
  "presets.standard": "Standard",
  "presets.custom": "Custom values",
  "presets.save": "Save as Preset…",
  "presets.rename": "Rename “{name}”…",
  "presets.delete": "Delete “{name}”",
  "presets.saveTitle": "Save as Preset",
  "presets.renameTitle": "Rename Preset",
  "presets.saveDetail": "{material} · {process}: {values}",
  "presets.name": "Name of the preset",
  "presets.placeholder": "Dark",
  "presets.saveButton": "Save",
  "presets.renameButton": "Rename",
  "presets.deleteAsk": "Delete the preset “{name}”?",
  "presets.deleteDetail":
    "{material} no longer offers it for {process}. Layers keep their values.",
  // Papercraft: a 3D model unfolded into paper (papercraft-sheet.ts).
  "menu.papercraft": "Papercraft…",
  "add.hint.papercraft":
    "A 3D model unfolded into paper to cut, fold and glue, with tabs and numbers",
  "words.papercraft":
    "papercraft, paper model, unfold, net, low poly, pepakura, origami",
  "papercraft.title": "Papercraft",
  "papercraft.source": "Model",
  "papercraft.source.shape": "Shape",
  "papercraft.source.file": "File",
  "papercraft.source.solidcraft": "SolidCraft",
  "papercraft.source.design": "3D view",
  "papercraft.shape": "Shape",
  "papercraft.shape.box": "Box",
  "papercraft.shape.prism": "Prism",
  "papercraft.shape.pyramid": "Pyramid",
  "papercraft.shape.cylinder": "Cylinder",
  "papercraft.shape.cone": "Cone",
  "papercraft.shape.icosphere": "Icosphere",
  "papercraft.shape.ball": "Ball",
  "papercraft.width": "Width",
  "papercraft.depth": "Depth",
  "papercraft.height": "Height",
  "papercraft.diameter": "Diameter",
  "papercraft.top": "Top",
  "papercraft.sides": "Sides",
  "papercraft.rings": "Rings",
  "papercraft.detail": "Detail",
  "papercraft.file": "File",
  "papercraft.choose": "Choose File…",
  "papercraft.noFile": "No file chosen",
  "papercraft.body": "Body",
  "papercraft.bodyHint": "The only body",
  "papercraft.part": "Part",
  "papercraft.partHint": "All parts put together",
  "papercraft.machine": "Machine",
  "papercraft.sheet": "Sheet",
  "papercraft.sheet.mat": "C1 mat",
  "papercraft.sheet.a4": "A4",
  "papercraft.sheet.a3": "A3",
  "papercraft.sheet.letter": "Letter",
  "papercraft.size": "Size",
  "papercraft.sizeHint": "As the model is",
  "papercraft.fit": "As large as the sheet",
  "papercraft.faces": "Faces at most",
  "papercraft.facesHint": "300 for detailed models",
  "papercraft.folds": "Folds",
  "papercraft.folds.score": "Score",
  "papercraft.folds.perforate": "Perforate",
  "papercraft.print": "Print",
  "papercraft.print.none": "Nothing",
  "papercraft.print.colors": "Colours",
  "papercraft.print.picture": "Picture",
  "papercraft.color": "Colour",
  "papercraft.tabs": "Glue tabs",
  "papercraft.numbers": "Numbers",
  "papercraft.hint":
    "Mountain folds are orange, valley folds blue; the same number marks the edges that glue together.",
  "papercraft.make": "Unfold",
  "papercraft.refused": "{field} is a number from {least} to {most}.",
  "papercraft.refusedAbove": "{field} is a number above 0, at most {most}.",
  "papercraft.made": "{name}: {pieces} with {seams} on {sheets}.",
  "papercraft.pieceOne": "1 piece",
  "papercraft.pieces": "{count} {count:piece|pieces}",
  "papercraft.seamOne": "1 glued edge",
  "papercraft.seams": "{count} glued edges",
  "papercraft.sheetOne": "1 sheet",
  "papercraft.sheets": "{count} {count:sheet|sheets}",
  "papercraft.onSheet":
    "It lies from sheet {at} on, after the sheets that the drawing fills.",
  "papercraft.simplified":
    "The model was simplified from {from} to {to} triangles.",
  "papercraft.pictureLost":
    "The model keeps no picture that Promptline reads: its faces are printed in colours.",
  "papercraft.open":
    "The model is open: {count} {count:edge borders no other face and gets|edges border no other face and get} no tab.",
  "papercraft.crowded":
    "{count} {count:tab found no room of its own and touches another part: cut it|tabs found no room of their own and touch another part: cut them} shorter by hand.",
  "papercraft.stopped": "The nesting was stopped: the pieces lie in a row.",
  "papercraft.failed": "No papercraft: {why}",
  "papercraft.why.flat": "the model is flat and makes no body of paper.",
  "papercraft.why.few":
    "the model has too few faces for a body of paper: take another one, or allow more faces.",
  "papercraft.why.sheet":
    "a face of the model is larger than the sheet: make the model smaller, choose As large as the sheet, or take a larger sheet.",
  "papercraft.why.empty":
    "the file holds no faces to unfold: export the model anew, as STL or 3MF.",
  "papercraft.why.many":
    "the model has {count} triangles, more than the {most} that Promptline unfolds: make it simpler in the program that it comes from.",
  "papercraft.why.broken":
    "the file is damaged, as a face names a point that it lacks: export the model anew.",
  "papercraft.why.unread":
    "Promptline can't read the file: export the model anew, as STL or 3MF.",
  "papercraft.why.apart":
    "the parts aren't put together yet: choose Assemble in 3D first, or name one part.",
  "papercraft.why.noPart":
    "the drawing has no part “{name}”: write its name as the layers show it.",
  "papercraft.why.sheets":
    "{count} {count:piece finds|pieces find} no sheet, as the drawing takes no more plates: make the model smaller, or unfold it in a new tab.",
  "papercraft.look.title": "Unfolding",
  "papercraft.look.pieces": "{laid} of {of} pieces laid",
  "chat.tool.unfold_model": "Unfold a 3D model into papercraft",
  "papercraft.name.piece": "piece",
  "papercraft.name.outline": "outline",
  "papercraft.name.mountain": "mountain folds",
  "papercraft.name.valley": "valley folds",
  "papercraft.name.numbers": "numbers",
  "papercraft.name.print": "print",
  "papercraft.name.cutLayer": "Cut",
  "papercraft.name.scoreLayer": "Score",
  "papercraft.name.numberLayer": "Numbers",
  "papercraft.name.printLayer": "Print",
  "papercraft.name.lineLayer": "Lines",
  "papercraft.name.step": "Add papercraft of {name}",
  // A picture that goes all the way round a cup (wrap-sheet.ts).
  "menu.wrapPicture": "Picture Round a Cup…",
  "add.hint.wrap-picture":
    "A new picture, or one of yours, all the way round a cup or a glass, without a visible join",
  "words.wrap-picture":
    "cup, mug, glass, tumbler, bottle, wrap, seamless, all round, panorama, endless, rotary, sublimation",
  "inspector.wrapPicture": "Picture All Round…",
  "hint.wrapPicture":
    "Makes a picture that goes all the way round the cup, so that nobody sees where it begins",
  "chat.wrapPicture": "Round a cup…",
  "wrap.title": "Picture Round a Cup",
  "wrap.name": "Round the cup",
  "wrap.machine": "Device",
  "wrap.measure": "Measured",
  "wrap.measure.across": "Across",
  "wrap.measure.round": "Round it, by tape",
  "wrap.wide.across": "Diameter",
  "wrap.wide.round": "Way round",
  "wrap.top": "At the top",
  "wrap.tapers": "Narrower at one end",
  "wrap.bottom": "At the bottom",
  "wrap.length": "Height of the print",
  "wrap.handle": "Keep the handle free",
  "wrap.gap": "Free at the handle",
  "wrap.wideHandle": "The handle may take half of the way round at most.",
  "wrap.source": "Picture",
  "wrap.source.new": "New picture",
  "wrap.source.own": "One of mine",
  "wrap.own": "File",
  "wrap.noFile": "None yet",
  "wrap.noOwn": "Choose the picture whose ends are joined.",
  "wrap.prompt": "What does it show?",
  "wrap.promptHint":
    "A quiet lake at dusk with a hut, watercolour, soft colours",
  "wrap.scene": "What does it show? (optional)",
  "wrap.sceneHint":
    "In a few words, in case the picture model paints what lies between its ends",
  "wrap.noPrompt": "Say what the picture shows.",
  "wrap.unread": "The picture {name} can't be read.",
  "wrap.edge": "Top and bottom",
  "wrap.edge.full": "Straight and full",
  "wrap.edge.flowing": "Flowing, no hard edge",
  "wrap.join": "Joins the ends",
  "wrap.join.auto": "Automatic",
  "wrap.join.here": "This computer alone",
  "wrap.join.model": "The picture model",
  "wrap.joinHint":
    "Joined here on the computer, it takes a second and costs nothing. Where that isn't good enough, the picture model paints what lies between the ends.",
  "wrap.hint":
    "Takes two to five minutes. You may close this sheet meanwhile: the chat shows the picture too.",
  "wrap.off":
    "No picture model is chosen under the chat, so only the ends of your own pictures are joined, here on the computer.",
  "wrap.make": "Make Picture",
  "wrap.joinEnds": "Join Its Ends",
  "wrap.again": "Try Again",
  "wrap.stop": "Stop",
  "wrap.close": "Close",
  "wrap.place": "Put on the Artboard",
  "wrap.placed": "The picture lies round the cup on the artboard.",
  "wrap.notPlaced": "The picture isn't in the chat any more.",
  "wrap.cup": "The cup with the picture; the arrow keys turn it",
  "wrap.turn": "Turned by {degrees}°",
  "wrap.showJoin": "Show the Join",
  "wrap.showHandle": "Show the Handle",
  "wrap.showMotif": "Show the Motif",
  "wrap.flat": "The picture twice side by side: its ends meet in the middle",
  "wrap.flatHandle":
    "The picture as it is printed, from one side of the handle to the other",
  "wrap.waiting": "The preview shows the picture once it is there.",
  "wrap.stage.draw": "The picture model paints the picture…",
  "wrap.stage.join": "Its ends are joined here on the computer…",
  "wrap.stage.bridge": "The picture model paints what lies between its ends…",
  "wrap.stage.again":
    "The join could still be seen: the picture model paints it once more…",
  "wrap.stage.finish": "The picture is fitted to the cup…",
  "wrap.failed": "There is no picture: {why}",
  "wrap.said.own":
    "The ends of the picture run on into each other as they are: nobody sees where it begins.",
  "wrap.said.here":
    "The ends of the picture are joined, here on the computer: nobody sees where it begins.",
  "wrap.said.model":
    "The ends of the picture are joined, what lies between them painted by the picture model: nobody sees where it begins.",
  "wrap.said.visible":
    "The join of the picture can still be seen where one looks for it. Try again, or have the picture model join the ends.",
  "wrap.said.handle":
    "The picture runs from one side of the handle to the other, its motif across from the handle.",
  "wrap.said.shown":
    "{share} % of its height is left, as the way round is so long for its height.",
  "inspector.joined": "Its ends joined to go all the way round a cup",
  // A 3D model taken apart into flat parts (flat-sheet.ts).
  "menu.flatParts": "3D Model in Flat Parts…",
  "add.hint.flat-parts":
    "A 3D model from a file taken apart into boards or layers for the laser, and put together again in 3D",
  "words.flat-parts":
    "3D model, STL, 3MF, OBJ, GLB, STEP, import, boards, plates, layers, slices, flat pack",
  "flat.title": "3D Model in Flat Parts",
  "flat.source": "Model",
  "flat.source.file": "File",
  "flat.source.solidcraft": "SolidCraft",
  "flat.fit": "Size",
  "flat.fit.file": "As in the file",
  "flat.fit.size": "By the longest side",
  "flat.fit.sheet": "By its boards",
  "flat.size": "Longest side",
  "flat.sheet": "Thickness of the sheet",
  "flat.sheetHint": "Auto",
  "flat.way": "Take apart",
  "flat.way.auto": "Boards, else layers",
  "flat.way.boards": "Boards only",
  "flat.way.layers": "Layers only",
  "flat.across": "Layers stacked",
  "flat.across.auto": "With fewest steps",
  "flat.across.z": "Upward",
  "flat.across.x": "From left to right",
  "flat.across.y": "From front to back",
  "flat.up": "Up in the file",
  "flat.up.auto": "By the format",
  "flat.up.z": "Z",
  "flat.up.y": "Y",
  "flat.up.x": "X",
  "flat.fingers": "Fingers and tabs",
  "flat.adapt": "Fit the joints to the sheet",
  "flat.pins": "Holes for pins",
  "flat.pinsHint": "None",
  "flat.letters": "Letters on hidden faces",
  "flat.letters.auto": "On layers",
  "flat.letters.all": "On all parts",
  "flat.letters.none": "None",
  "flat.hint":
    "The parts go onto the plates and stand together in the 3D view. Export a STEP file as STL or 3MF first.",
  "flat.make": "Take Apart",
  "flat.made":
    "{name}: {parts} {parts:part|parts} on {plates} {plates:plate|plates}, from a sheet of {sheet} mm.",
  "flat.rod":
    "{name} is a rod, {wide} mm across and {long} mm long: buy it, the laser doesn't cut it.",
  "flat.left": "{name} is no board and stays out.",
  "flat.other": "Plate {at} takes a sheet of {thickness} mm.",
  "flat.failed": "The model stays in one piece: {why}",
  "flat.note.corners":
    "{count} {count:edge|edges} where two boards take the same place got fingers.",
  "flat.note.tabs":
    "{count} {count:edge|edges} of a board that {count:ends|end} on another got tabs, and the other board slots.",
  "flat.note.crossings":
    "{count} {count:pair|pairs} of boards that cross got half a slot each.",
  "flat.note.passes":
    "{count} {count:board goes|boards go} through a slot of another.",
  "flat.note.resheeted":
    "The model is drawn for boards of {boards} mm. They are {sheet} mm thick now, and the model stays as large.",
  "flat.note.adapted":
    "The model is drawn for boards of {boards} mm. They are {sheet} mm thick now, with fingers and slots made anew for it, and the model stays as large.",
  "flat.note.both":
    "Carved on both faces, of which only the laser side is engraved: {names}.",
  "flat.note.slanted":
    "Edges that are slanted or rounded in the model, which the laser cuts upright: {names}.",
  "flat.note.thickness":
    "The boards of the model are {boards} mm thick and the sheet {sheet} mm, so that their joints don't fit: take the model {factor} times as large, with boards as thick as the sheet, or a sheet of {boards} mm.",
  "flat.note.open":
    "{count} {count:body|bodies} of the model {count:lacks|lack} faces: look at {count:its|their} parts, as an edge may be missing.",
  "flat.note.small":
    "{count} {count:part|parts} of layers too small to cut stayed out.",
  "flat.note.pins":
    "The layers have no room for pins that run through all of them.",
  "flat.note.stopped": "The nesting was stopped: the parts lie in a row.",
  "flat.note.letters":
    "{count} {count:part has|parts have} no room for a letter: sort {count:it|them} as {count:it comes|they come} off the plate.",
  "flat.why.cloud": "it is a cloud of points without faces.",
  "flat.why.boards":
    "it has no boards that could be as thick as the sheet; give its size instead.",
  "flat.why.sheet": "the thickness of the sheet is missing.",
  "flat.why.layers":
    "{name} takes {count} layers of {sheet} mm, more than {most}; make it smaller or the sheet thicker.",
  "flat.why.parts":
    "it gives {count} parts, more than {most}; make it smaller or the sheet thicker.",
  "flat.why.none": "none of its bodies is a board; take it apart into layers.",
  "flat.why.large":
    "{name} is {width} × {height} mm, larger than the plate of {across} × {down} mm; its longest side may be {size} mm, now it is {now} mm.",
  "flat.why.plates":
    "{count} of the {all} parts find no plate; make it smaller or the sheet thicker.",
  "flat.name.step": "Take {name} apart into flat parts",
  "flat.name.layer": "layer",
  "flat.name.cutLayer": "Cut",
  "flat.name.engraveLayer": "Engrave",
  "flat.name.scoreLayer": "Score",
  "flat.name.carved": "engraving",
  "flat.name.stands": "next layer",
  "chat.tool.make_flat_parts": "Take a 3D model apart into flat parts",
  "chat.tool.make_board_kit": "Make a piece of boards",
  // Alignment marks: the O1 prints them beside a design, the X1 or the C1 finds them
  // and lays the cut lines onto the print.
  "marks.layer": "Alignment marks",
  "marks.mark": "Alignment mark",
  "marks.placed":
    "Alignment marks added: the O1 prints three marks beside the design, as its cut lines are cut after the print by the X1 or the C1. There, Align to marks finds them and lays the cut lines onto the print.",
  "marks.placedAgain":
    "The alignment marks moved with the design: the O1 prints them where it lies now.",
  "marks.cannot": "No alignment marks",
  "marks.nothing":
    "The plate needs a design that the O1 prints and lines that are cut after it, on a layer that cuts or as a sticker's contour.",
  "marks.noRoom":
    "The marks don't fit on the plate beside the design: move it {by} mm further in, or cut around the print with Cut around print instead.",
  "marks.ask": "Find the marks with the close camera?",
  "marks.askDetail":
    "The X1 moves its laser head over the {stops} marks of the print and takes a close photo of each, about {seconds} s in all, then the head goes home. Close the lid and keep your hands out.",
  "marks.go": "Take Photos",
  "marks.look.title": "Align to marks",
  "marks.look.photo": "Taking the photo of the bed or fetching the scan",
  "marks.look.finding": "Finding the marks",
  "marks.look.close": "Mark {done} of {of} with the close camera",
  "marks.aligned":
    "The cut lines lie on the print: turned {angle}°, moved {x} mm across and {y} mm down; the marks are {error} mm off at most, {how}. Leave the material where it lies, then open the plate in xTool Studio.",
  "marks.how.near": "found by the close camera",
  "marks.how.far": "found on the overview photo only",
  "marks.how.mixed": "found partly on the overview photo only",
  "marks.how.scan": "found on the scan of the C1",
  "marks.declined":
    "The head didn't move, so the overview photo alone counted: check the lines on the photo before you cut.",
  "marks.offset":
    "On the canvas, the design lies {x} mm across and {y} mm down short of the print: the offset kept between the O1 and the {device}, which the step of the {device} adds back, so that the cut lands on the print.",
  "marks.noMarks":
    "The drawing has no alignment marks, so nothing moved: Cut around print cuts around what is printed instead. The O1's file gets marks when its print has lines to cut, or add them from + › Alignment Marks.",
  "marks.notCutter":
    "Show the plate of the O1, the X1 or the C1 first, whose print the X1 or the C1 cuts after the O1.",
  "marks.noDevice":
    "Pair the {device} first, or lay a photo or scan of it under the drawing.",
  "marks.noPhoto":
    "No photo or scan of the {device} lies under the plate shown.",
  "marks.missing":
    "Only {found} of the 3 marks were found, and {candidates} {candidates:place|places} looked like one: check that all three lie on the material, uncovered and well lit, then try again. Nothing moved.",
  "marks.several":
    "The marks of {count} designs were found: select the design to align, then try again. Nothing moved.",
  "marks.scale":
    "The marks lie {percent} % farther apart or closer than drawn: the print, the thickness or the material doesn't match. Nothing moved.",
  "marks.residual":
    "The marks don't lie as drawn: {error} mm off, more than {limit} mm. Nothing moved.",
  "laser.alignMarks": "Align to marks",
  "laser.tipAlignMarks":
    "Find the three marks that the O1 printed and lay the original cut lines onto the print",
  "laser.alignMarksHint":
    "A print of the O1 with marks beside it: lay it on the X1's bed or the C1's mat as it comes. On the X1, this takes a photo of the bed, finds the three marks on it, then photographs each with the close camera once you let the head move; on the C1, it fetches the last scan of the mat. Then it turns and moves the design's own cut lines onto the print, in one step, and says how precise it is. Where a mark is missing or the marks don't lie as drawn, nothing moves.",
  "laser.alignMarksUntried":
    "Tried with made-up photos only, not yet on a real print: check the cut lines on the photo before you cut.",
  "laser.aligningMarks": "Finding the marks …",
  "menu.alignMarks": "Alignment Marks",
  "menu.removeAlignMarks": "Remove Alignment Marks",
  "words.alignMarks":
    "O1, X1, C1, print then cut, multi-device, marks, align, registration",
  // A failure as the page starts.
  "failure.canvas": "Promptline couldn't start its canvas: {reason}",
  // A failure of the window later on, in a note that goes by itself.
  "failure.later": "That didn't work: {reason}",
  "failure.close": "Close",
  // The canvas started again after its graphics engine broke, such as when its memory ran out.
  "canvas.renewed":
    "The canvas ran out of memory and started again. Your drawing is unchanged.",
  // The tools of the C1, their values, vinyl in colours, iron-on vinyl and bleed.
  "check.fill-open":
    "{count} open {count:path|paths} on the layer {layer}, whose tool fills: it fills closed shapes only.",
  "check.pen-outline":
    "{count} {count:text|texts} in an outline font on the layer {layer}: the tool draws each letter twice, round its edge. Take a single-line font, such as Hershey Sans, or a tool that fills.",
  "check.tool-unlisted":
    "The layer {layer} runs a tool that xTool Studio 1.11 doesn't offer for the C1 yet: it stops the job until a later version does.",
  "check.iron-on":
    "The layer {layer} is ironed onto fabric. Heat transfer vinyl and transfer paper for light fabric go to xTool Studio mirrored, as they are laid face down; transfer paper for dark fabric goes as drawn. Leave the Mirror of xTool Studio off, or it turns the design back.",
  "check.iron-on-picture":
    "{count} {count:picture|pictures} on the layer {layer} of transfer paper for light fabric {count:isn't PNG, so it|aren't PNG, so they} can't be mirrored for printing: free {count:its background, which makes it|their background, which makes them} PNG.",
  "layers.c1ToolOf": "Tool of the C1 for {name}",
  "layers.c1ToolHint":
    "Which tool of the C1 runs the layer, as xTool Studio names it; its values follow",
  "layers.c1Of": "{setting} of {name}",
  "layers.ironOn": "Iron-on",
  "layers.ironOnHint":
    "A material ironed onto fabric: heat transfer vinyl and transfer paper for light fabric go to xTool Studio mirrored, as they are laid face down; paper for dark fabric as drawn",
  "layers.ironOn.none": "Not ironed on",
  "layers.ironOn.vinyl": "Heat transfer vinyl",
  "layers.ironOn.light-paper": "Transfer paper, light fabric",
  "layers.ironOn.dark-paper": "Transfer paper, dark fabric",
  "c1.tool.fine-cut": "Fine-point blade",
  "c1.tool.deep-cut": "Deep-point blade",
  "c1.tool.knife": "Cutting blade",
  "c1.tool.rotary": "Rotary blade",
  "c1.tool.ultrasonic": "Ultrasonic cutter",
  "c1.tool.ultrasonic-chop": "Ultrasonic chop",
  "c1.tool.ultrasonic-punch": "Ultrasonic punch",
  "c1.tool.emboss-line": "Emboss, line",
  "c1.tool.foil-line": "Hot foil pen, line",
  "c1.tool.pen-line": "Pen, line",
  "c1.tool.print": "Ink",
  "c1.tool.emboss-fill": "Emboss, fill",
  "c1.tool.foil-fill": "Hot foil pen, fill",
  "c1.tool.pen-fill": "Pen, fill",
  "c1.pressure": "Pressure",
  "c1.speed": "Speed",
  "c1.passes": "Passes",
  "c1.foil": "Foil",
  "c1.tip": "Tip",
  "c1.temperature": "Temperature",
  "c1.pen": "Pen",
  "c1.width": "Line width",
  "c1.spacing": "Fill line spacing",
  "c1.angle": "Fill angle",
  "c1.pattern": "Fill pattern",
  "c1.power": "Ultrasonic power",
  "c1.effect": "Print effect",
  "c1.bleed": "Bleed",
  "c1.foil.gold": "Gold",
  "c1.foil.silver": "Silver",
  "c1.foil.red": "Red",
  "c1.foil.rose-gold": "Rose gold",
  "c1.foil.purple": "Purple",
  "c1.foil.none": "No foil",
  "c1.tip.bold": "Bold tip",
  "c1.tip.medium": "Medium tip",
  "c1.tip.fine": "Fine tip",
  "c1.pen.black": "Black",
  "c1.pen.red": "Red",
  "c1.pen.orange": "Orange",
  "c1.pen.yellow": "Yellow",
  "c1.pen.green": "Green",
  "c1.pen.cyan": "Cyan",
  "c1.pen.blue": "Blue",
  "c1.pen.purple": "Purple",
  "c1.pattern.lines": "Lines",
  "c1.pattern.zigzag": "Rectangular",
  "c1.pattern.spiral": "Spiral",
  "c1.effect.vivid": "Vivid",
  "c1.effect.anti-bleed": "Anti-bleed",
  "c1.effect.plain-paper": "Plain paper",
  "c1.effect.light-transfer": "Transfer on light fabric",
  "c1.layer.foil": "Foil {foil}",
  "c1.layer.pen": "Pen {pen}",
  "inspector.vinyl": "Vinyl in Colours…",
  "inspector.vinylHint":
    "Splits the design by colour: a sheet of vinyl of each colour, each its own job with the same marks, and weeding lines",
  "chat.tool.make_vinyl": "Cut a design in vinyl",
  "vinyl.title": "Cut in Vinyl",
  "vinyl.align": "Colours meet by",
  "vinyl.align.marks": "Registration marks",
  "vinyl.align.frame": "A frame",
  "vinyl.align.none": "Nothing",
  "vinyl.weeding": "Weeding lines",
  "vinyl.weeding.across": "Across",
  "vinyl.weeding.down": "Down",
  "vinyl.weeding.both": "Across and down",
  "vinyl.weeding.none": "None",
  "vinyl.margin": "Margin",
  "vinyl.iron": "Iron-on vinyl (heat transfer), mirrored",
  "vinyl.hint":
    "Each colour goes on a layer and a plate of its own, kiss cut: a job for each sheet of vinyl. Lift each colour with transfer tape and lay its marks on those of the colour before.",
  "vinyl.make": "Cut in Vinyl",
  "vinyl.refused": "The margin is above 0 and at most {most} mm.",
  "vinyl.laser":
    "Vinyl is PVC, which the laser of the {machine} must never cut: it gives off chlorine. Make plate {plate} one of the C1 first.",
  "vinyl.printer":
    "The {machine} prints and cuts nothing: make plate {plate} one of the C1 first.",
  "vinyl.layer": "Vinyl {color}",
  "vinyl.plate": "Colour {number}: {color}",
  "vinyl.mark": "Registration mark",
  "vinyl.frame": "Frame",
  "words.vinyl": "vinyl, colours, layers, iron-on, heat transfer, HTV, mirror",
  // The iron-on template: its command, its sheet, its names and its guide.
  "inspector.ironTemplate": "Iron-on Template…",
  "inspector.ironTemplateHint":
    "A template with a window for each piece of iron-on vinyl or transfer paper, which lays them on a T-shirt, a bag, a pillow or a cap exactly where they go",
  "chat.tool.add_iron_on_template": "Make an iron-on template",
  "words.ironTemplate":
    "iron-on, template, stencil, placement, T-shirt, shirt, bag, pillow, cap, HTV, transfer",
  "ironTemplate.title": "Iron-on Template",
  "ironTemplate.garment": "For",
  "ironTemplate.garment.tshirt-kids": "Kids' T-shirt",
  "ironTemplate.garment.tshirt-adult": "Adult T-shirt",
  "ironTemplate.garment.tote": "Tote bag",
  "ironTemplate.garment.pillow": "Pillow",
  "ironTemplate.garment.cap": "Cap",
  "ironTemplate.size": "Size",
  "ironTemplate.placement": "Place",
  "ironTemplate.placement.chest": "Middle of the chest",
  "ironTemplate.placement.left-chest": "Left chest",
  "ironTemplate.placement.back": "Back",
  "ironTemplate.material": "Template of",
  "ironTemplate.material.baking-paper": "Baking paper (C1), stays on",
  "ironTemplate.material.card": "Card (C1), for a series",
  "ironTemplate.material.plywood": "Plywood 3 mm (X1), for a series",
  "ironTemplate.material.acrylic": "Acrylic 3 mm (X1), for a series",
  "ironTemplate.distance": "From the collar",
  "ironTemplate.width": "Garment width",
  "ironTemplate.clearance": "Room around a piece",
  "ironTemplate.hint":
    "A template for each colour, in the order of ironing, its edge against the collar and its notches on the crease of the garment folded in half. Each piece drops into its own window only; the numbers are cut out. The chat makes the one-page guide.",
  "ironTemplate.make": "Make Templates",
  "ironTemplate.layer": "Iron-on templates",
  "ironTemplate.name": "Template {number}: {color}",
  "ironTemplate.window": "Window {number}",
  "ironTemplate.number": "Number {number}",
  "ironTemplate.titleName": "Name of {template}",
  "ironTemplate.color.red": "Red",
  "ironTemplate.color.orange": "Orange",
  "ironTemplate.color.yellow": "Yellow",
  "ironTemplate.color.green": "Green",
  "ironTemplate.color.turquoise": "Turquoise",
  "ironTemplate.color.blue": "Blue",
  "ironTemplate.color.purple": "Purple",
  "ironTemplate.color.pink": "Pink",
  "ironTemplate.color.brown": "Brown",
  "ironTemplate.color.black": "Black",
  "ironTemplate.color.white": "White",
  "ironTemplate.color.grey": "Grey",
  "ironTemplate.color.gold": "Gold",
  "ironTemplate.color.silver": "Silver",
  "ironTemplate.color.print": "Print",
  "ironGuide.kind": "Iron-on guide",
  "ironGuide.crease":
    "Fold it in half down the middle and press a crease with the iron, then open it flat.",
  "ironGuide.creaseCap":
    "Find the seam down the middle of the front of the cap and set the cap on a firm pad.",
  "ironGuide.lay.neck":
    "Lay template {number} ({color}) on it: its curved edge snug against the collar, its notches on the crease.",
  "ironGuide.lay.straight":
    "Lay template {number} ({color}) on it: its edge along the top edge, its notches on the crease.",
  "ironGuide.lay.brim":
    "Lay template {number} ({color}) on it: its curved edge along the brim, its notch on the seam.",
  "ironGuide.drop.vinyl":
    "Drop each {color} piece into its window, glue side down. Each piece fits only its own window.",
  "ironGuide.drop.light-paper":
    "Drop each printed piece into its window, printed side down. Each piece fits only its own window, the right way round.",
  "ironGuide.drop.dark-paper":
    "Peel each printed piece off its backing and drop it into its window, printed side up. Each piece fits only its own window, the right way round.",
  "ironGuide.pressStays":
    "Lay a second sheet of baking paper over it all and press with the iron as the material says. The template stays on.",
  "ironGuide.nextStays":
    "Let it cool and lift both sheets of baking paper off.",
  "ironGuide.nextLifted": "Then the next colour:",
  "ironGuide.tack":
    "Lay baking paper over the pieces and tack each one briefly with the tip of the iron.",
  "ironGuide.lift": "Lift the template off carefully; the pieces stay.",
  "ironGuide.pressAll":
    "Lay baking paper over everything and press it all with the iron as the material says.",
  "ironGuide.doneVinyl":
    "Done: peel off what the material says to peel, warm or cold, and enjoy it.",
  "ironGuide.donePaper":
    "Done: peel the paper off as the material says, warm or cold, and enjoy it.",
  "folding.text.card": "Name on the front",
  "folding.text.envelope": "Address",
  "folding.textFont": "Font",
  "folding.textHint.card":
    "In gold foil with the hot foil pen of the C1, in one line of a single-line font",
  "folding.textHint.envelope":
    "With the pen of the C1, in one line of a single-line font",
  "field.bleed": "Bleed",
  "hint.bleed":
    "How far the print of a sticker reaches beyond its cut, so that no white rim shows",
  // The guided test of the devices (src/shared/device-tests.ts); its steps are data of their own in device-test-list.ts.
  "deviceTest.menu": "Test My Devices…",
  "deviceTest.title": "Test My Devices",
  "deviceTest.intro":
    "Many functions never ran on a real device. Here you test them, one step after the other. Nothing moves by itself: you allow each movement first, and you start each job.",
  "deviceTest.count": "{done} of {of} {of:test|tests} done",
  "deviceTest.countFailed": "{failed} didn't work",
  "deviceTest.devices": "Which devices do you test?",
  "deviceTest.paired": "paired",
  "deviceTest.pair": "Pair {device}",
  "deviceTest.goOn": "Go On",
  "deviceTest.begin": "Begin",
  "deviceTest.allDone": "Every test for these devices is done.",
  "deviceTest.stage.look": "Only look",
  "deviceTest.stage.move": "The device moves",
  "deviceTest.stage.make": "Cut, engrave and print",
  "deviceTest.minutes": "about {minutes} min",
  "deviceTest.state.works": "works",
  "deviceTest.state.fails": "doesn't work",
  "deviceTest.state.skipped": "skipped",
  "deviceTest.state.open": "open",
  "deviceTest.does.none": "Nothing moves in this test.",
  "deviceTest.does.moves":
    "The device moves in this test. You allow it each time.",
  "deviceTest.does.makes":
    "Something is cut, engraved or printed in this test. You start each job yourself.",
  "deviceTest.needs": "What you need",
  "deviceTest.pass": "This is how it looks right",
  "deviceTest.wrong": "What may go wrong",
  "deviceTest.marks":
    "Once the test works, the mark “Experimental” goes away here at: {marks}.",
  "deviceTest.last": "Last time: {state}, on {day}, with Promptline {app}.",
  "deviceTest.start": "Start",
  "deviceTest.startAgain": "Test Again",
  "deviceTest.forget": "Discard Result",
  "deviceTest.step": "Step {at} of {of}",
  "deviceTest.look": "Look at this",
  "deviceTest.works": "Works",
  "deviceTest.fails": "Doesn't Work",
  "deviceTest.skip": "Skip",
  "deviceTest.next": "Next",
  "deviceTest.have": "Yes, Go On",
  "deviceTest.back": "Back",
  "deviceTest.list": "All Tests",
  "deviceTest.close": "Stop for Now",
  "deviceTest.note": "What did you see? One line is enough.",
  "deviceTest.photo": "Keep the photo or the scan with it",
  "deviceTest.openDrawing": "Open the Test Drawing",
  "deviceTest.noDrawing": "The drawing of this test isn't in front.",
  "deviceTest.waits":
    "Promptline is still working in another drawing. The test drawing opens once that is done.",
  "deviceTest.said": "Promptline says",
  "deviceTest.working": "Promptline is working …",
  "deviceTest.values":
    "The file sets these values. They are careful values to start with, not xTool's own.",
  "deviceTest.drawing": "Test – {name}",
  "deviceTest.copy": "Copy Report",
  "deviceTest.save": "Save Report…",
  "deviceTest.copied": "The report is on the clipboard.",
  "deviceTest.saved": "The report is saved.",
  "deviceTest.failedHere": "Didn't work",
  "deviceTest.failedHint": "Your test on {day} didn't work. {note}",
  "deviceTest.onComputer": "On the computer: {command}",
  "deviceTest.warn.moves.x1":
    "The X1 is about to move its head, and maybe its bed. Close the lid. Keep your hands off. Stay beside the machine.",
  "deviceTest.warn.moves.c1":
    "The C1 is about to move the mat. Keep your hands off the mat. Stay beside the machine.",
  "deviceTest.warn.moves.o1":
    "The O1 is about to move. Close the lid. Keep your hands off the board. Stay beside the machine.",
  "deviceTest.warn.refuses.x1":
    "Nothing should move here. Keep your hands off all the same. If the X1 moves, press stop.",
  "deviceTest.warn.refuses.c1":
    "Nothing should move here. Keep your hands off the C1 all the same.",
  "deviceTest.warn.refuses.o1":
    "Nothing should move here. Keep your hands out of the O1 all the same.",
  "deviceTest.warn.makes.x1":
    "The X1 is about to laser. You start the job. Keep the lid closed. Stay beside the machine until it is done.",
  "deviceTest.warn.makes.c1":
    "The C1 is about to cut, write or print. You start the job. Keep your hands off the knife and the mat. Stay beside the machine until it is done.",
  "deviceTest.warn.makes.o1":
    "The O1 is about to print. You start the job. Keep the lid closed. Stay beside the machine until it is done.",
  "deviceTest.report.title": "Test of the xTool devices with Promptline",
  "deviceTest.report.test": "Test",
  "deviceTest.report.device": "Device",
  "deviceTest.report.result": "Result",
  "deviceTest.report.day": "Date",
  "deviceTest.report.app": "Promptline",
  "deviceTest.report.firmware": "Firmware",
  "deviceTest.report.note": "Seen",
  "deviceTest.report.step": "Step {at} of {of}",
  "deviceTest.report.said": "Promptline said in step {at}",
  "deviceTest.report.failed": "What didn't work",
  "deviceTest.report.open": "Still open",
  "deviceTest.report.photo":
    "Promptline kept a photo or a scan with it, which the chat can look at.",
  "deviceTest.report.file": "xTool devices test",
  "words.device-test":
    "test, try out, experimental, check, devices, X1, C1, O1, results, guide",
  "chat.tool.read_device_tests": "Read the device tests",
} as const;

export type MessageKey = keyof typeof EN;

const DE: Record<MessageKey, string> = {
  "window.canvas": "Zeichenfläche",
  "window.canvasHelp":
    "Tab wählt das nächste Objekt aus, die Pfeiltasten verschieben es, F6 geht weiter zum nächsten Teil des Fensters.",
  "window.edit": "Bearbeiten",
  "window.view": "Ansicht",
  "window.menu": "Menü",
  "window.undo": "Rückgängig",
  "window.redo": "Wiederholen",
  "window.undoKeys": "Rückgängig ({keys})",
  "window.redoKeys": "Wiederholen ({keys})",
  "window.zoomOut": "Verkleinern",
  "window.zoomFit": "Arbeitsfläche einpassen",
  "window.zoomIn": "Vergrößern",
  "window.settings": "Einstellungen",
  "window.sidebar": "Seitenleiste",
  "window.resizeSidebar":
    "Ziehen, um die Seitenleiste breiter oder schmaler zu machen",
  "fonts.kind": "Schriften",
  "fonts.font": "Schrift",
  "fonts.load": "Schriftdatei laden …",
  "fonts.document": "In diesem Dokument",
  "fonts.app": "Mit Promptline",
  "fonts.singleLine": "Einlinig, zum Linien-Gravieren",
  "fonts.system": "Auf diesem Computer",
  "fonts.reading": "Die Schriften dieses Computers werden gelesen …",
  "fonts.unread": "{file} lässt sich nicht lesen.",
  "fonts.tooLarge": "{file} ist größer als {most} MB.",
  "fonts.noFont":
    "{file} ist keine Schrift, die Promptline liest: TrueType, OpenType oder WOFF.",
  "fonts.lacksBox":
    "Die Schrift {font} hat kein {characters} und zeichnet dafür ein leeres Kästchen, das die Maschine mit herstellt. Eine andere Schrift hat es vielleicht.",
  "fonts.lacksGap":
    "Die Schrift {font} hat kein {characters} und lässt dort eine Lücke. Eine andere Schrift hat es vielleicht.",
  "window.toggleSidebar": "Seitenleiste ein- oder ausblenden",
  "window.untitled": "Ohne Titel",
  "file.sampleName": "Beispielprojekt",
  "number.point": ",",
  "tabs.documents": "Dokumente",
  "tabs.new": "Neuer Tab",
  "tabs.close": "Tab schließen",
  "tabs.closeNamed": "{name} schließen",
  "tabs.next": "Nächster Tab",
  "tabs.previous": "Vorheriger Tab",
  "tabs.reopen": "Geschlossenen Tab wieder öffnen",
  "tabs.duplicate": "Tab duplizieren",
  "tabs.closeOthers": "Andere Tabs schließen",
  "tabs.edited": "Bearbeitet",
  "tabs.kept": "Dieses Projekt bleibt vorerst offen",
  "tabs.keptWhy": "Ein Gerät holt noch sein Foto oder seinen Scan dafür.",
  "tabs.opensLater":
    "Das Projekt öffnet sich in einem eigenen Tab, sobald die Arbeit in diesem fertig ist.",
  "window.edited": "{name} — Bearbeitet",
  "tools.tools": "Werkzeuge",
  "shortcuts.title": "Tastenkürzel",
  "shortcuts.close": "Tastenkürzel schließen",
  "shortcuts.file": "Datei",
  "shortcuts.edit": "Bearbeiten",
  "shortcuts.view": "Ansicht",
  "shortcuts.nudge": "Auswahl verschieben",
  "shortcuts.nudgeFar": "Weiter verschieben",
  "shortcuts.escape": "Abbrechen oder Auswahl aufheben",
  "shortcuts.fields": "Felder",
  "shortcuts.step": "Zahl um 1 ändern",
  "shortcuts.stepFar": "Zahl um 10 ändern",
  "shortcuts.stepFine": "Zahl um 0,1 ändern",
  "shortcuts.formula": "Formel beginnen, mit den Parametern zur Auswahl",
  "shortcuts.enter": "Wert übernehmen, sodass Rückgängig ihn zurücknimmt",
  "shortcuts.cancelPick":
    "Wahl einer Seite, Kurve oder eines Objekts abbrechen",
  "shortcuts.zoom": "Zoomen",
  "shortcuts.pan": "Ansicht verschieben",
  "shortcuts.nextPart": "Zum nächsten Teil des Fensters",
  "shortcuts.previousPart": "Zum vorigen Teil des Fensters",
  "shortcuts.wheel": "Mausrad",
  "shortcuts.middle": "Mittlere Maustaste",
  "shortcuts.spaceDrag": "Leertaste + Ziehen",
  "shortcuts.delete": "Entf",
  "shortcuts.pageUp": "Bild ↑",
  "shortcuts.pageDown": "Bild ↓",
  "tools.select": "Auswählen",
  "tools.pen": "Zeichenstift",
  "tools.rectangle": "Rechteck",
  "tools.ellipse": "Ellipse",
  "tools.text": "Text",
  "tools.hand": "Hand",
  "tools.add": "Form, QR-Code oder Bild hinzufügen",
  "tools.measure": "Messen",
  "status.measured": "Abstand und Winkel, die das Werkzeug Messen gemessen hat",
  "tools.withKey": "{tool} ({key})",
  "status.status": "Status",
  "status.pointer": "Die Position des Zeigers auf der Arbeitsfläche",
  "status.zoom": "Der Zoom, bei 100 % in Originalgröße",
  "status.zoomField": "Zoom in Prozent",
  "status.zoomLevels": "Zoomstufen",
  "status.zoomSelection": "Auswahl einpassen",
  "status.showGrid": "Raster einblenden",
  "status.spacing": "Der Abstand des Rasters",
  "status.auto": "Auto",
  "status.snap": "Am Raster ausrichten",
  "status.outline": "Pfadansicht",
  "status.showPhoto": "Foto/Scan einblenden",
  "status.showFound":
    "Materialerkennung einblenden: das gefundene Material, wo sich lasern oder drucken lässt, und seine Halter",
  "panels.panels": "Bereiche",
  "panels.chat": "Chat",
  "panels.layers": "Ebenen",
  "panels.inspector": "Inspektor",
  "panels.history": "Verlauf",
  "panels.features": "Aufbau",
  "features.empty":
    "Noch nichts Parametrisches. Formen und Teile aus dem +-Menü, Formeln, Bedingungen und Objekte, die anderen folgen, stehen hier, in der Reihenfolge ihres Entstehens.",
  "features.parameters": "Parameter",
  "features.objects": "Objekte",
  "features.usedBy": "genutzt von {count}",
  "features.box": "Teil von {name}",
  "features.reads": "liest {names}",
  "features.constraints": "Bedingungen: {count}",
  "features.follows": "folgt {name}",
  "features.centres": "mittig auf {name}",
  "features.along": "entlang {name}",
  "features.radius": "Radius von {name}",
  "features.pin": "geheftet an {name}",
  "features.select": "{name} auswählen",
  "history.start": "Geöffnet",
  "history.you": "Du",
  "history.goTo": "Zurück oder vor zu „{label}“",
  "history.more": "{count} {count:weiteren Schritt|weitere Schritte} zeigen",
  "history.keep": "Zwischenstand merken",
  "history.keepHint":
    "Merkt sich die Zeichnung, wie sie jetzt ist, um mit einem Schritt zu ihr zurückzukehren",
  "history.checkpointName": "Zwischenstand {count}",
  "history.checkpoint": "Zwischenstand",
  "history.backTo":
    "Zurück zum Zwischenstand „{name}“, als ein Schritt, den Rückgängig zurücknimmt",
  "history.heights":
    "Zurück oder vor zu „{label}“ und auf der Zeichenfläche zeigen, wo der rote Punkt gemessen hat",
  "chat.intro":
    "Beschreibe, was du zeichnen möchtest, und Claude Code oder Codex zeichnet es auf die Zeichenfläche.",
  "chat.plan":
    "Claude Code und Codex arbeiten mit deinen eigenen Abos und den Werkzeugen von Promptline. Im Internet schlagen sie nach, wenn du willst.",
  "chat.message": "Nachricht",
  "chat.placeholder": "Eine Box 10 × 8 cm …",
  "chat.send": "Senden",
  "chat.stop": "Stoppen",
  "chat.steerPlaceholder":
    "Schreib dazwischen: Der Agent liest es beim nächsten Schritt …",
  "chat.steerWaiting": "Wird beim nächsten Schritt gelesen",
  "chat.steered": "Während der Arbeit geschrieben",
  "chat.find": "Im Chat suchen",
  "chat.toEnd": "Zur neuesten Nachricht",
  "chat.findNone": "Kein Treffer",
  "chat.findCount": "{at} von {count}",
  "chat.findEarlier": "Früherer Treffer",
  "chat.findLater": "Späterer Treffer",
  "chat.media": "Bilder und PDFs",
  "chat.mediaTitle": "Bilder und PDFs des Chats",
  "chat.mediaNone": "Der Chat hat noch keine Bilder oder PDFs erstellt.",
  "chat.mediaPictures": "Bilder ({count})",
  "chat.mediaFiles": "PDFs und Dateien ({count})",
  "chat.mediaOlderOne": "1 ältere Version",
  "chat.mediaOlder": "{count} ältere Versionen",
  "chat.mediaShow": "Bild {number} zeigen",
  "chat.mediaAll": "Alle",
  "chat.mediaDone": "Fertig",
  "chat.showInChat": "Im Chat zeigen",
  "chat.drawOn": "Darauf zeichnen",
  "chat.copy": "Kopieren",
  "chat.picture": "Bild {number} von {count}",
  "chat.slidePrevious": "Vorheriges Bild",
  "chat.slideNext": "Nächstes Bild",
  "chat.keepPicture": "Im Chat behalten",
  "chat.placePicture": "Auf die Zeichenfläche",
  "chat.chosenPicture": "Das gewählte Bild",
  "chat.slideTitle": "{count} Entwürfe – wähle einen",
  "chat.slideTitleOne": "Ein neues Bild",
  "chat.slideChosen": "Entwurf {number} gewählt",
  "chat.slideChosenOne": "Bild gewählt",
  "chat.slideOthers": "Alle zeigen",
  "chat.slideFold": "Einklappen",
  "chat.choosePicture": "Dieses nehmen",
  "chat.choicePrompt": "Nimm Entwurf {number}.",
  "chat.choicePromptOne": "Nimm dieses Bild.",
  "chat.choiceChip": "Entwurf {number}",
  "chat.dictate": "Diktieren",
  "speech.end": "Fertig gesprochen",
  "speech.discard": "Verwerfen",
  "speech.keys": "Enter: fertig, Esc: verwerfen",
  "speech.starting": "Mikrofon wird gestartet …",
  "speech.listening": "Ich höre zu …",
  "speech.writing": "Wird aufgeschrieben …",
  "speech.ask": "Spracherkennung herunterladen?",
  "speech.askDetail":
    "Promptline schreibt hier auf dem Computer auf, was du sagst, ohne einen Dienst. Dafür lädt es einmalig Whisper, die freie Spracherkennung von OpenAI: {megabytes} MB von huggingface.co. Nichts von dem, was du sagst, verlässt den Computer.",
  "speech.askLoad": "Herunterladen",
  "speech.look.download":
    "Whisper, die Spracherkennung, wird geladen, einmalig",
  "speech.look.ready": "Du kannst jetzt diktieren",
  "speech.look.readyHint":
    "Klicke auf das Mikrofon neben der Nachricht und sprich",
  "speech.look.nothing": "Nichts gehört",
  "speech.look.nothingHint":
    "Prüfe im System, welches Mikrofon verwendet wird und wie laut es ist",
  "speech.look.failed": "Nichts aufgeschrieben",
  "speech.why.denied":
    "Promptline darf das Mikrofon nicht verwenden: Erlaube es in den Datenschutzeinstellungen des Systems.",
  "speech.why.missing": "Es ist kein Mikrofon angeschlossen.",
  "speech.why.busy": "Ein anderes Programm verwendet das Mikrofon.",
  "chat.sketch": "Skizze",
  "sketch.title": "Skizze",
  "sketch.tools": "Werkzeuge der Skizze",
  "sketch.pen": "Stift",
  "sketch.line": "Linie",
  "sketch.rect": "Rechteck",
  "sketch.ellipse": "Ellipse",
  "sketch.text": "Text",
  "sketch.dimension": "Maß",
  "sketch.eraser": "Radierer",
  "sketch.thin": "Dünn",
  "sketch.medium": "Mittel",
  "sketch.thick": "Dick",
  "sketch.black": "Schwarz",
  "sketch.red": "Rot",
  "sketch.blue": "Blau",
  "sketch.green": "Grün",
  "sketch.undo": "Rückgängig",
  "sketch.clear": "Leeren",
  "sketch.ground": "Hintergrund",
  "sketch.drawing": "Zeichnung",
  "sketch.blank": "Leer",
  "sketch.place": "Was hinter der Skizze liegt",
  "sketch.picture": "Bild",
  "sketch.dropAsk": "Diese Skizze verwerfen?",
  "sketch.dropDetail":
    "Sie ist noch nicht in der Nachricht, und nichts bringt sie zurück.",
  "sketch.drop": "Verwerfen",
  "region.dropAsk": "Deine Markierung verwerfen?",
  "region.dropDetail":
    "Das Bild bleibt, wie es ist, und nichts bringt die Markierung zurück.",
  "sketch.bed": "Foto des Betts",
  "sketch.pictures": "Bilder des Chats",
  "sketch.pictureNumber": "Bild {number}",
  "sketch.textHint": "Text",
  "sketch.valueHint": "Wert, etwa 30 mm",
  "sketch.view": "Sichtbarer Ausschnitt",
  "sketch.paper": "Blatt der Skizze",
  "sketch.send": "In den Chat",
  "sketch.file": "Skizze",
  "region.title": "Nur das hier ändern",
  "region.tools": "Werkzeuge zum Markieren",
  "region.brush": "Pinsel",
  "region.lasso": "Lasso",
  "region.eraser": "Radierer",
  "region.paper": "Das Bild: markiere, was sich ändert",
  "region.hint":
    "Markiere die Stelle mit dem Pinsel oder dem Lasso. Alles außerhalb bleibt genau so.",
  "region.prompt": "Was soll sich dort ändern?",
  "region.send": "Ändern",
  "region.gone": "Dieses Bild ist nicht mehr im Chat.",
  "region.png": "Nur bei einem PNG-Bild lässt sich eine Stelle ändern.",
  "region.mask":
    "Die markierte Stelle ließ sich nicht lesen. Markiere sie noch einmal.",
  "region.empty": "Markiere zuerst die Stelle, die sich ändert.",
  "chat.tool.generate_pictures": "Bilder erzeugen",
  "chat.tool.make_wrap_picture": "Rundum-Bild erzeugen",
  "chat.tool.wait_for_pictures": "Auf die Bilder warten",
  "chat.tool.wait_for_solidcraft": "Auf SolidCraft warten",
  "chat.tool.cancel_pictures": "Bilder abbrechen",
  "chat.tool.set_style_reference": "Stil des Projekts festlegen",
  "chat.tool.change_picture_region": "Eine Stelle im Bild ändern",
  "chat.tool.upscale_picture": "Bild scharf vergrößern",
  "chat.tool.bring_picture_to_500_ppi": "Bild auf 500 PPI bringen",
  "chat.tool.show_pictures": "Bilder ansehen",
  "chat.tool.check_document": "Für die Maschine prüfen",
  "chat.tool.acknowledge_findings": "Befunde als in Ordnung markieren",
  "chat.tool.reserve_area": "Fläche freihalten",
  "chat.tool.personalize_picture": "Design für andere Namen neu erzeugen",
  "chat.tool.order_cuts": "Schnittreihenfolge optimieren",
  "chat.tool.outline_pieces": "Umrisse als Pfade zeichnen",
  "chat.tool.set_guides": "Hilfslinien setzen",
  "chat.tool.export_svg": "Als SVG exportieren",
  "chat.tool.set_material": "Material setzen",
  "chat.tool.make_series": "Serie erstellen",
  "chat.tool.personalize_design": "Mit Namen personalisieren",
  "chat.tool.add_registration_marks": "Passermarken hinzufügen",
  "chat.tool.make_sticker": "Sticker erstellen",
  "chat.tool.add_weeding": "Entgittern",
  "chat.tool.add_sticker_sheet": "Stickerbogen füllen",
  "chat.tool.add_peel_tabs": "Abziehlaschen hinzufügen",
  "chat.tool.estimate_price": "Preis berechnen",
  "chat.tool.quote_price": "Angebot erstellen",
  "chat.tool.list_steps": "Schritte der Geräte auflisten",
  "chat.tool.set_step": "Schritt setzen",
  "chat.tool.open_step_in_xtool": "Schritt in xTool Studio öffnen",
  "chat.tool.measure_device_offset": "Versatz zwischen Geräten messen",
  "chat.tool.add_part": "Teil hinzufügen",
  "chat.tool.add_puzzle": "Puzzle hinzufügen",
  "chat.tool.add_dimensions": "Bemaßen",
  "chat.tool.measure": "Messen",
  "chat.tool.make_material_test": "Materialtest anlegen",
  "chat.tool.make_kerf_test": "Fugentest anlegen",
  "chat.tool.apply_kerf": "Entwurf auf die Fuge bringen",
  "chat.tool.move_layer": "Ebene verschieben",
  "chat.tool.remove_layer": "Ebene entfernen",
  "chat.tool.align_objects": "Objekte ausrichten",
  "chat.tool.repeat_objects": "Objekte wiederholen",
  "chat.tool.nest_objects": "Teile verschachteln",
  "chat.tool.list_plates": "Platten auflisten",
  "chat.tool.show_plate": "Platte zeigen",
  "chat.tool.set_plate_machine": "Platte auf anderer Maschine machen",
  "chat.tool.set_plate_back": "Platte beidseitig gravieren",
  "chat.tool.add_plate": "Platte hinzufügen",
  "chat.tool.remove_plate": "Platte entfernen",
  "chat.tool.name_plate": "Platte benennen",
  "chat.tool.open_in_xtool": "In xTool Studio öffnen",
  "chat.tool.save_xtool_files": "xTool-Dateien speichern",
  "chat.tool.count_fits": "Zählen, wie viele noch passen",
  "chat.tool.fit_text_in_shape": "Text in eine Form einpassen",
  "chat.tool.add_stencil_bridges": "Stege in die Schrift setzen",
  "chat.tool.weld_letters": "Buchstaben verbinden",
  "chat.tool.add_cake_topper": "Tortenstecker hinzufügen",
  "chat.tool.update_cake_topper": "Tortenstecker ändern",
  "chat.tool.move_objects": "Objekte verschieben",
  "chat.tool.group_objects": "Objekte gruppieren",
  "chat.tool.ungroup": "Gruppierung aufheben",
  "chat.tool.add_qr_code": "QR-Code hinzufügen",
  "chat.tool.add_code": "Code hinzufügen",
  "chat.tool.make_stamp": "Stempel erstellen",
  "chat.tool.search_icons": "Icons suchen",
  "chat.tool.add_icon": "Icon hinzufügen",
  "chat.tool.list_templates": "Meine Vorlagen auflisten",
  "chat.tool.insert_template": "Vorlage einfügen",
  "chat.tool.save_template": "Vorlage sichern",
  "chat.tool.mark_name": "Namen im Motiv markieren",
  "chat.tool.change_name": "Anderen Namen ins Motiv zeichnen",
  "chat.tool.draw_names": "Namen einer Liste ins Motiv zeichnen",
  "chat.tool.review_names": "Namen im Motiv ansehen",
  "chat.tool.lay_out_names": "Namen auf die Platten legen",
  "chat.tool.rename_template": "Vorlage umbenennen",
  "chat.tool.start_variants": "Varianten beginnen",
  "chat.tool.put_in_variant": "In eine Variante legen",
  "chat.tool.pick_variant": "Variante nehmen",
  "chat.tool.constrain_side": "Seite festlegen",
  "chat.tool.unconstrain_side": "Seite freigeben",
  "chat.tool.spread_along_side": "Entlang einer Seite verteilen",
  "chat.tool.centre_on": "Auf Objekt zentrieren",
  "chat.tool.text_radius_from": "Text an Kreis biegen",
  "chat.tool.text_along": "Text an Pfad setzen",
  "chat.tool.join_paths": "Pfade verbinden",
  "chat.tool.normalize_paths": "Pfade bereinigen",
  "chat.tool.smooth_path": "Pfade glätten",
  "chat.tool.draw_as_lines": "Als Strichzeichnung zeichnen",
  "chat.tool.remove_background": "Hintergrund entfernen",
  "chat.tool.cut_out_object": "Objekt freistellen",
  "chat.tool.read_text": "Text lesen",
  "chat.tool.make_depth_map": "Tiefenkarte erstellen",
  "chat.tool.round_corners": "Ecken abrunden",
  "chat.tool.make_exact": "Kreise und Geraden exakt machen",
  "chat.tool.break_apart": "Zerlegen",
  "chat.tool.fill_holes": "Löcher füllen",
  "chat.tool.remove_subpaths": "Teile von Pfaden entfernen",
  "chat.tool.combine_shapes": "Formen kombinieren",
  "chat.tool.add_contour": "Kontur hinzufügen",
  "chat.tool.trace_picture": "Bild nachzeichnen",
  "chat.tool.make_layered_picture": "Schichtbild erstellen",
  "chat.tool.make_inlay": "Intarsie erstellen",
  "chat.tool.split_part": "Ein Teil in Stücke teilen",
  "chat.tool.vectorize_picture": "Bild für den Laser vektorisieren",
  "chat.tool.capture_bed": "Bett des X1 fotografieren",
  "chat.tool.capture_detail_photo": "Detailfoto mit der Nahkamera aufnehmen",
  "chat.tool.measure_height": "Höhe mit dem roten Punkt messen",
  "chat.tool.fetch_c1_scan": "Scan des C1 holen",
  "chat.tool.fetch_o1_scan": "Scan der Platte des O1 holen",
  "chat.tool.list_print_passes": "Drucke auf dem O1 auflisten",
  "chat.tool.add_print_pass": "Druck auf dem O1 hinzufügen",
  "chat.tool.update_print_pass": "Druck auf dem O1 ändern",
  "chat.tool.set_pass_mask": "Festlegen, wo ein Druck druckt",
  "chat.tool.align_print_to_scan": "Auf den Druck ausrichten",
  "chat.tool.preview_print_passes": "Drucke auf dem Material zeigen",
  "chat.tool.list_parts": "Teile auflisten",
  "chat.tool.place_parts": "Teile in 3D platzieren",
  "chat.tool.label_parts": "Teilebuchstaben ritzen",
  "chat.tool.build_in_solidcraft": "In SolidCraft bauen",
  "chat.tool.set_joints": "Gelenke in 3D festlegen",
  "chat.tool.show_3d": "In 3D zeigen",
  "chat.tool.render_3d": "3D-Bilder rendern",
  "chat.tool.render_product": "Produktbilder rendern",
  "chat.productProgress": "Bild {done} von {of}",
  "chat.tool.offer_3d_view": "3D-Modell zum Drehen anbieten",
  "chat.tool.read_from_solidcraft": "Aus SolidCraft zurücklesen",
  "chat.tool.read_bed": "Bett lesen",
  "chat.tool.set_material_zone": "Materialbereich setzen",
  "chat.tool.cut_scan": "Um den Druck auf Scan oder Foto schneiden",
  "chat.tool.trace_blank": "Rohling erfassen",
  "chat.tool.place_on_blanks": "Design auf die Rohlinge setzen",
  "chat.tool.print_onto_cut_parts": "Auf die geschnittenen Teile drucken",
  "chat.tool.make_jig": "Schablone erstellen",
  "chat.tool.fill_jig": "In die Schablone drucken",
  "chat.tool.add_alignment_marks": "Ausrichtmarken für den O1 setzen",
  "chat.tool.align_to_marks": "Schnitt an den Marken des Drucks ausrichten",
  "chat.tool.set_bed_photo":
    "Foto/Scan ein- oder ausblenden, behalten oder entfernen",
  "chat.tool.add_test_cross": "Testkreuz hinzufügen",
  "chat.tool.align_camera": "Kamera am Laser ausrichten",
  "chat.tool.live_view": "Livebild des X1 zeigen",
  "chat.tool.crop_picture": "Bild zuschneiden",
  "chat.tool.put_picture_on_part": "Bild aufs Teil legen",
  "chat.tool.sticker_from_picture": "Sticker aus Bild erstellen",
  "chat.tool.engrave_picture": "Bild für Gravur vorbereiten",
  "chat.tool.compare_engraving": "Rastermethoden vergleichen",
  "chat.tool.outline_stroke": "Kontur in Fläche umwandeln",
  "chat.tool.list_fonts": "Schriften auflisten",
  "chat.tool.add_text": "Text hinzufügen",
  "chat.tool.set_parameter": "Parameter setzen",
  "chat.tool.add_finger_box": "Box mit Fingerzinken erstellen",
  "chat.tool.update_box": "Box ändern",
  "chat.tool.add_mechanism": "Scharnier, Riegel oder Schloss erstellen",
  "chat.tool.update_mechanism": "Scharnier, Riegel oder Schloss ändern",
  "chat.tool.add_living_hinge": "Biegescharnier für eine Biegung schneiden",
  "chat.tool.stretch_path": "Pfad strecken",
  "chat.tool.scale_keeping_slots": "Skalieren, Schlitze behalten",
  "chat.tool.assemble_parts": "Teile in 3D zusammensetzen",
  "chat.tool.add_folding": "Faltschachtel, Karte oder Umschlag hinzufügen",
  "chat.tool.update_folding": "Faltschachtel, Karte oder Umschlag ändern",
  "chat.tool.replace_picture": "Bild ersetzen",
  "chat.tool.add_picture": "Bild platzieren",
  "chat.tool.import_svg": "SVG-Dateien platzieren",
  "chat.tool.read_svg": "SVG-Datei lesen",
  "chat.tool.make_assembly_guide": "Montageanleitung erstellen",
  "chat.tool.edit_assembly_guide": "Montageanleitung bearbeiten",
  "chat.guideSteps": "Schritt für Schritt",
  "chat.guideEdit": "Bearbeiten",
  "chat.download": "Herunterladen",
  "chat.downloaded": "Gespeichert",
  "chat.downloadGone": "Nicht mehr da",
  "chat.pictureFile": "Bild",
  "chat.openFile": "Öffnen",
  "chat.guideFile": "PDF · {size}",
  "chat.made": "{day}.{month}.{year}, {hours}:{minutes}",
  "chat.sizeKb": "{n} KB",
  "chat.sizeMb": "{whole},{tenth} MB",
  "guide.lang": "de",
  "guide.kind": "Montageanleitung",
  "guide.need": "Was du brauchst",
  "guide.tools": "Werkzeug und Material",
  "guide.parts": "Teile",
  "guide.lettered":
    "Jedes Teil trägt seinen Buchstaben fein geritzt, auf einer Seite, die nach dem Zusammenbau nicht zu sehen ist.",
  "guide.steps": "Schritte",
  "guide.step": "Schritt {n}",
  "guide.time": "Dauer",
  "guide.level": "Schwierigkeit",
  "guide.easy": "leicht",
  "guide.medium": "mittel",
  "guide.hard": "anspruchsvoll",
  "guide.tip": "Tipp",
  "guide.warning": "Achtung",
  "guide.hold": "Festhalten",
  "guide.holdOne":
    "Teil {part} hält erst, wenn Teil {by} sitzt: halte es bis dahin fest.",
  "guide.holdMany":
    "Die {count} Teile {parts} halten erst, wenn Teil {by} sitzt: halte sie bis dahin fest.",
  "guide.plates": "Wo die Teile liegen",
  "guide.platesHint":
    "Finde jedes Teil an seinem Buchstaben auf den Platten, so wie der Laser sie schneidet.",
  "guide.plate": "Platte {n}",
  "guide.onPlates": "Platten {plates}",
  "guide.stepsFromTo": "Schritte {from} bis {to}",
  "guide.turnJig":
    "Platte {front} lasern, die Vorderseite: Sie graviert die Vorderseite und schneidet den Rohling zuletzt aus dem Blatt. Das Blatt liegen lassen, den Rohling herausnehmen, {how} wenden und wieder in sein Loch legen. Dann Platte {back} lasern, die Rückseite: Sie graviert sie und schneidet die Teile aus.",
  "guide.turnFrame":
    "Platte {front} lasern, die Vorderseite: Sie graviert die Vorderseite und ritzt vier Ecken um den Rohling auf die Unterlage. Den Rohling herausnehmen, {how} wenden und wieder in die Ecken legen. Dann Platte {back} lasern, die Rückseite: Sie graviert sie und schneidet die Teile aus.",
  "guide.turnSideways": "seitlich, von links nach rechts",
  "guide.turnUpsideDown": "kopfüber, von oben nach unten",
  "guide.turnTip":
    "Blatt oder Rohling an den Rändern festkleben, damit sich zwischen den beiden Aufträgen nichts verschiebt, und den Fokus nicht ändern.",
  "guide.done": "Fertig",
  "guide.made": "Erstellt mit Promptline",
  "guide.progress": "Schritt {n} von {count}",
  "guide.ticks": "{count} von {all} erledigt",
  "guide.picture": "Bild {number} von {count}",
  "guide.back": "Zurück",
  "guide.next": "Weiter",
  "guide.finish": "Fertig",
  "guide.ticked": "Erledigt",
  "guide.gone":
    "Diese Anleitung ist nicht mehr da, etwa weil Promptline neu gestartet ist: Bitte den Chat, sie neu zu erstellen.",
  "guide.editTitle": "Anleitung bearbeiten",
  "guide.editHint":
    "Speichern macht eine neue Version der PDF mit dem heutigen Datum; die ältere bleibt darunter.",
  "guide.title": "Titel",
  "guide.cover": "Titelbild",
  "guide.coverDesign": "Die Teile auf den Platten",
  "guide.coverPiece": "Das fertige Stück in 3D",
  "guide.changeCover": "Titelbild ändern",
  "guide.stepText": "Was in Schritt {n} zu tun ist",
  "guide.tipHint": "Tipp (optional)",
  "guide.warningHint": "Achtung (optional)",
  "guide.addPicture": "Bild aus dem Chat hinzufügen",
  "guide.swapPicture": "Bild {number} von Schritt {n} tauschen",
  "guide.removePicture": "Bild {number} von Schritt {n} entfernen",
  "guide.addStep": "Schritt hinzufügen",
  "guide.deleteStep": "Schritt {n} löschen",
  "guide.moveStep":
    "Ziehen, um Schritt {n} zu verschieben, oder mit den Pfeiltasten",
  "guide.choosePicture": "Wähle ein Bild aus dem Chat",
  "guide.noPictures":
    "Der Chat hat noch keine Bilder: Bitte ihn um eine 3D-Ansicht oder ein Bild, oder schick ein Foto.",
  "guide.save": "Speichern",
  "guide.leave": "Änderungen an der Anleitung verwerfen?",
  "guide.leaveDetail":
    "Was du seit dem Öffnen geändert hast, steht noch in keiner PDF. „Speichern“ macht daraus eine neue Version.",
  "guide.leaveAct": "Änderungen verwerfen",
  "guide.cancel": "Abbrechen",
  "guide.saving": "Wird gespeichert …",
  "guide.refusedTitle": "Die Anleitung braucht einen Titel.",
  "guide.refusedText":
    "Schritt {steps} hat keinen Text: Schreib, was zu tun ist.",
  "guide.refusedBare":
    "Schritt {steps} hat kein Bild. Jeder Schritt braucht mindestens ein eigenes Bild.",
  "guide.refusedBorrowed":
    "Schritt {steps} zeigt nur Bilder, die auch andere Schritte zeigen. Gib ihm ein eigenes Bild.",
  "guide.refusedLetters":
    "Die Schritte nennen Teile, die die Anleitung nicht hat: {letters}.",
  "guide.refusedGone":
    "Die Dateien dieser Anleitung oder eines Bildes sind nicht mehr da, etwa weil Promptline neu gestartet ist.",
  "guide.refusedFailed": "Die Anleitung konnte nicht gespeichert werden.",
  "guide.outdated":
    "Der Entwurf hat sich geändert, seit diese Anleitung entstand (Teile {parts}): Ihre Maße, Platten und Bilder zeigen die Teile, wie sie waren. „An den Entwurf anpassen“ zeigt sie, wie sie jetzt sind; deine Texte bleiben.",
  "guide.update": "An den Entwurf anpassen",
  "guide.updateHint":
    "Zeichnet die 3D-Bilder, die Teileliste und den Plan der Platten so, wie der Entwurf jetzt ist, in einer neuen Version. Deine Texte, Tipps und Fotos bleiben.",
  "guide.updating": "Zeichnet …",
  "guide.updated":
    "Die Anleitung zeigt den Entwurf, wie er jetzt ist, in einer neuen Version.",
  "guide.updatedGone":
    "Schritt {list} setzt Teile ein, die es nicht mehr gibt: Lösche ihn, oder ändere Text und Bild.",
  "guide.updatedKept":
    "Schritt {list} behält sein Bild von vorher, das nur der Chat neu zeichnen kann.",
  "guide.updatedAdded":
    "Neu im Entwurf und noch ohne Schritt: {list}. Bitte den Chat, die Anleitung damit neu zu erstellen.",
  "guide.refusedModel":
    "Die Bilder ließen sich nicht zeichnen, meist weil Teile des Entwurfs noch keinen Platz in 3D haben. Bitte den Chat, sie zu platzieren, und versuche es dann noch einmal.",
  "chat.tool.import_xs": "xTool-Studio-Projekt importieren",
  "chat.tool.web_search": "Im Internet suchen",
  "chat.web.search": "Sucht im Internet: {query}",
  "chat.tool.read_web_page": "Eine Internetseite lesen",
  "chat.web.read": "Liest {site}",
  "chat.tool.read_atomm": "Atomm-Projekt lesen",
  "chat.tool.import_atomm": "Atomm-Projekt importieren",
  "chat.tool.import_pdf": "PDF platzieren",
  "chat.turnSteps": "Schritte des Agenten: {count}",
  "chat.steps": "{count} {count:Schritt|Schritte}",
  // Was eine Aufgabe des Chats gekostet hat, und was von den Limits des Plans übrig ist.
  "usage.decimal": "{whole},{tenth}",
  "usage.seconds": "{s} s",
  "usage.minutes": "{m} Min. {s} s",
  "usage.hours": "{h} Std. {m} Min.",
  "usage.thousand": "{n} Tsd.",
  "usage.million": "{n} Mio.",
  "usage.tokens": "{n} Tokens",
  "usage.cached": "{tokens}, {share} aus dem Cache",
  "usage.percent": "{n} %",
  "usage.underOne": "< 1 %",
  "usage.fiveHours": "{share} des 5-Stunden-Limits",
  "usage.week": "{share} des Wochenlimits",
  "usage.usd": "≈ {whole},{cents} USD",
  "usage.costHint":
    "Was die Aufgabe gekostet hat: wie lange sie gedauert hat, ihre Tokens und wie viel der Limits deines Plans in der Zeit verbraucht wurde, auch durch deine anderen Chats mit dem Agenten",
  "usage.leftFiveHours": "5 Std.: {share} übrig",
  "usage.leftWeek": "Woche: {share} übrig",
  "usage.until": "{left} bis {time}",
  "usage.time": "{hours}:{minutes}",
  "usage.date": "{day}.{month}.",
  "usage.hintClaude":
    "Was von den Limits deines Claude-Plans übrig ist, wie Claude Code es um {time} gesagt hat",
  "usage.hintCodex":
    "Was von den Limits deines ChatGPT-Plans übrig ist, wie Codex es um {time} geschrieben hat",
  // Wenn ein Limit des Plans knapp wird oder den Agenten anhält, und wie die Aufgabe weitergeht.
  "limit.window.300": "5-Stunden-Limits",
  "limit.window.10080": "Wochenlimits",
  "limit.low":
    "Nur noch {share} des {window} von {agent} übrig, bis {time}: Promptline hat ihn gebeten, einen Zwischenstand zu merken und zu notieren, was noch offen ist.",
  "limit.lowOpen":
    "Nur noch {share} des {window} von {agent} übrig: Promptline hat ihn gebeten, einen Zwischenstand zu merken und zu notieren, was noch offen ist.",
  "limit.stopped": "{agent} hat an einem Limit deines Plans angehalten.",
  "limit.resumes": "Es geht um {time} von selbst weiter",
  "limit.in": "in {left}",
  "limit.now": "jetzt",
  "limit.resets": "Das Limit beginnt um {time} neu.",
  "limit.cancel": "Nicht von selbst weitermachen",
  "limit.switch": "Mit {agent} weitermachen",
  "limit.goOn": "Mach mit der Aufgabe weiter.",
  "progress.left": "Noch zu tun",
  "progress.done": "Erledigt: {items}",
  "chat.keep": "Behalten",
  "chat.before": "Vorher",
  "chat.beforeHint":
    "Gedrückt halten, um die Zeichnung vor dieser Antwort zu sehen",
  "chat.discard": "Verwerfen",
  "chat.undoAnswer": "Änderungen dieser Antwort zurücknehmen",
  "chat.answerUndone": "Änderungen zurückgenommen",
  "chat.redoAnswer": "Wiederherstellen",
  "chat.undoLaterTitle": "Auch die späteren Änderungen zurücknehmen?",
  "chat.undoLater":
    "Weitere Schritte nach dieser Antwort: {count}. Sie gehen mit ihr zurück, in einem Schritt; „Wiederherstellen“ bringt alles zurück.",
  "chat.undoLaterButton": "Alles zurücknehmen",
  "chat.retry": "Erneut senden",
  "chat.stalled": "Keine Antwort seit {seconds} s.",
  "chat.stallRetry": "Erneut versuchen",
  "chat.stallStop": "Abbrechen",
  "chat.pictureJob": "Bilder in Arbeit: {count}",
  "chat.solidcraft.build": "SolidCraft beginnt den Bau",
  "chat.solidcraft.view": "SolidCraft nimmt die Ansicht auf",
  "chat.solidcraft.parts": "SolidCraft baut: {done} von {total} Teilen",
  "chat.solidcraft.check":
    "SolidCraft prüft das Modell: {total} {total:Teil|Teile} gebaut",
  "chat.solidcraft.joints":
    "SolidCraft bewegt die Gelenke: {total} {total:Teil|Teile} gebaut",
  "chat.solidcraft.picture": "SolidCraft macht das Bild des Modells",
  "chat.pictureJobFailed": "Keine Bilder: {why}",
  "picture.why.limit":
    "Dein ChatGPT-Kontingent ist aufgebraucht: Weiter geht es, sobald es neu beginnt.",
  "picture.why.noKey":
    "Für {provider} ist noch kein Schlüssel gespeichert: Speichere einen in den Einstellungen unter „Bilder“.",
  "picture.why.signIn":
    "Du bist nicht bei OpenRouter angemeldet: Melde dich in den Einstellungen unter „Bilder“ an.",
  "picture.why.key":
    "{provider} nimmt den Schlüssel nicht an: Prüfe ihn in den Einstellungen unter „Bilder“.",
  "picture.why.keyLimit":
    "Der Schlüssel hat sein Limit bei {provider} erreicht: Erhöhe es dort oder melde dich in den Einstellungen neu an.",
  "picture.why.credit":
    "Das Guthaben bei {provider} ist aufgebraucht: Lade es dort auf.",
  "picture.why.busy":
    "{provider} nimmt gerade keine Anfragen mehr an: Warte ein wenig und versuche es noch einmal.",
  "picture.why.rules": "{provider} hat das Bild nach seinen Regeln abgelehnt.",
  "picture.why.offline":
    "{provider} ist nicht erreichbar: Prüfe die Internetverbindung.",
  "picture.why.none":
    "{provider} hat kein Bild geschickt: Versuche es noch einmal oder beschreibe es anders.",
  "picture.why.broke":
    "Die Antwort von {provider} ist abgebrochen: Versuche es noch einmal.",
  "picture.why.model":
    "Das Modell bei {provider} hat kein Bild gemacht, das kostet nichts: Versuche es noch einmal oder wähle unter dem Chat ein anderes Bildmodell.",
  "picture.why.noCodex":
    "Die Codex-App ist nicht installiert: Installiere sie von OpenAI und melde dich mit ChatGPT an, oder wähle unter dem Chat ein anderes Bildmodell.",
  "picture.why.notSaved": "Das Bild kam, ließ sich aber nicht speichern: {why}",
  "chat.picturesMissing": "{count} {count:Bild kam|Bilder kamen} nicht: {why}",
  "chat.pictureJobReady": "Bilder in Arbeit: {ready} von {count} da",
  "chat.pictureJobCancel": "Abbrechen",
  "chat.pictureJobCancelled": "Bilder abgebrochen.",
  "chat.pictureJobCancelledKept":
    "Bilder abgebrochen; die {count} fertigen bleiben.",
  "chat.pictureStyle": "Bildstil für den Laser",
  "chat.pictureStyleNone": "Freier Stil",
  "chat.pictureClear": "Ohne Hintergrund",
  "chat.pictureClearHint":
    "Neue Bilder kommen als Motiv allein mit transparentem Hintergrund, für Sticker und Gravuren",
  "style.line": "Strichzeichnung",
  "style.woodcut": "Holzschnitt",
  "style.stipple": "Punktiert",
  "style.grey": "Graustufen, kontrastreich",
  "style.relief": "Relief",
  "style.photo": "Foto zum Gravieren",
  "chat.styleReference": "Stil des Projekts",
  "chat.styleReferenceHint":
    "Neue Bilder übernehmen den Stil dieses Bildes, damit alle Seiten gleich aussehen",
  "chat.styleReferenceUse": "Für neue Bilder nutzen",
  "chat.styleReferenceRemove": "Entfernen",
  "chat.styleReferenceSet": "Als Stil des Projekts",
  "chat.styleReferenceNone":
    "Noch kein Stil: Das erste Bild, das du wählst, wird es.",
  "chat.regionEdit": "Nur das hier ändern",
  "chat.pictureRefused":
    "Das Bildmodell hat das nach seinen eigenen Regeln abgelehnt, wie oft bei Figuren aus Spielen und Filmen, Logos und echten Personen; Promptline kann das nicht abschalten. Ein Bild des Motivs, das du selbst schickst, zeichnet Promptline mit „Für den Laser vektorisieren“ ohne Bildmodell in Linien nach.",
  "chat.lines": "Enter sendet, Umschalt+Enter beginnt eine neue Zeile",
  "layers.kerf": "Fuge",
  "layers.kerfOf": "Die Schnittfuge von {name} in mm",
  "layers.kerfHint":
    "Die Breite in mm, die ein Schnitt wegbrennt; jede Datei für das Gerät setzt die Kontur eines Teils um die Hälfte davon nach außen und jedes Loch um die Hälfte nach innen. Leer für keine.",
  "layers.cutModeOf": "Wie der C1 {name} schneidet",
  "layers.cutModeHint":
    "Wie tief das Messer des C1 diese Ebene schneidet: im Halbschnitt nur durch den Sticker, das Trägerpapier bleibt ganz; im Durchschnitt durch beides; oder wie das Material in xTool Studio sagt.",
  "layers.cutMode.material": "Material",
  "layers.cutMode.kiss": "Halbschnitt",
  "layers.cutMode.through": "Durchschnitt",
  "chat.working": "Läuft",
  "chat.toolDone": "Fertig",
  "chat.toolFailed": "Fehlgeschlagen",
  "chat.link.ask": "{site} im Browser öffnen?",
  "chat.link.open": "Öffnen",
  "nest.look.searching": "Sucht die größte Größe",
  "nest.look.fits": "{size} mm passt",
  "nest.look.misses": "{size} mm passt nicht",
  "nest.look.placing": "Verschachtelt bei {size} mm",
  "nest.look.nesting": "Verschachtelt",
  "nest.look.try": "Versuch {tries}",
  "nest.look.ways": "{tries} von {of} Wegen",
  "nest.look.rest": "bester Rest {rest} %",
  "nest.look.plate": "Platte {plate}",
  "nest.look.stop": "Verschachteln beenden (Esc)",
  "nest.look.fitting": "Zählt, wie viele noch passen",
  "nest.look.count": "{count}×",
  "menu.depthMap": "Tiefenkarte erstellen",
  "depth.name": "Tiefenkarte von {name}",
  "depth.remakePictureModel": "Mit Bildmodell neu erstellen",
  "depth.remakeLocal": "Lokal neu erstellen",
  "depth.look.download": "Tiefenmodell wird geladen …",
  "depth.look.megabytes": "{received} von {total} MB",
  "upscale.look.download": "Lade das Modell zum Schärfen, einmalig",
  "upscale.look.running": "Bild wird scharf vergrößert",
  "upscale.look.tiles": "{done} von {total} Teilen",
  "upscale.look.done": "{factor}× scharf vergrößert",
  "upscale.look.local":
    "{factor}× vergrößert, ohne Modell, das sich nicht laden ließ",
  "sharpness.coarse":
    "Zu grob für diese Größe: {dpi} dpi, der Laser braucht etwa {needed} dpi.",
  "sharpness.coarsePrint":
    "Zu grob für einen scharfen Druck: {dpi} dpi, der Druck braucht etwa {needed} dpi.",
  "ppi.look.running": "{name} wird auf 500 PPI gebracht",
  "ppi.look.done": "{name} hat 500 PPI, vom Modell geschärft",
  "ppi.look.local": "{name} hat 500 PPI",
  "ppi.kept": "{ppi} PPI, bleibt beim Skalieren bei 500",
  "ppi.making": "{ppi} PPI, wird auf 500 gebracht",
  "ppi.capped": "{ppi} PPI, mehr hält ein so großes Bild nicht",
  "ppi.own": "{ppi} PPI",
  "ppi.bring": "Auf 500 PPI bringen",
  "hint.ppi":
    "Macht das Bild scharf mit 500 Pixeln pro Zoll seiner Größe, aus dem Bild wie es jetzt ist, und hält es dabei, wenn sich seine Größe ändert",
  "model3d.look.download": "TripoSR für 3D-Modelle wird geladen, einmalig",
  "model3d.look.downloadIsnet":
    "ISNet zum Freistellen von Fotos wird geladen, einmalig",
  "model3d.look.starting": "3D-Modell wird erstellt …",
  "model3d.look.loading": "TripoSR wird gestartet …",
  "model3d.look.cutting": "ISNet stellt das Motiv des Fotos frei …",
  "model3d.look.seeing": "TripoSR sieht sich das Bild an …",
  "model3d.look.shaping": "Oberfläche des 3D-Modells wird geformt …",
  "model3d.look.gpu": "auf der Grafikkarte",
  "model3d.look.cpu": "auf dem Prozessor, das dauert einige Minuten",
  "model3d.look.online": "fal.ai erstellt das 3D-Modell …",
  "model3d.look.done": "3D-Modell erstellt",
  "model3d.look.doneOnline": "3D-Modell von fal.ai erstellt",
  "look.why.liner": "Das Modell für Strichzeichnungen",
  "look.why.unsaid": "ohne Angabe von Gründen",
  "look.why.offline":
    "{model} ließ sich nicht von {host} laden ({why}): Prüfe die Internetverbindung.",
  "look.why.damaged": "{model} kam beschädigt an: Versuche es später erneut.",
  "look.why.noModel": "Das Modell ließ sich nicht laden: {why}",
  "look.why.stopped": "{model} ist abgebrochen: {why}",
  "look.why.late": "Es hat zu lange gedauert: Versuche es später erneut.",
  "look.why.subject":
    "Das Motiv steht nicht allein im Bild, und ISNet zum Freistellen ließ sich nicht laden: Nimm ein Bild mit transparentem Hintergrund.",
  "look.why.cutting":
    "Das Motiv muss zuerst freigestellt werden, und ISNet ließ sich nicht laden: {why}",
  "look.why.nothingCut":
    "ISNet hat kein Motiv gefunden, das sich von seiner Umgebung abhebt.",
  "look.why.nothingSeen":
    "TripoSR hat im Bild keinen Körper gefunden: Nimm eines von einem ganzen Gegenstand, leicht von oben gesehen.",
  "look.why.nothingAtPoint":
    "SAM hat dort kein Objekt gefunden: Klicke mit rechts in die Mitte des Objekts.",
  "look.why.nothingLeft":
    "Das Objekt, das SAM gefunden hat, ließ sich nicht aus dem Bild ausschneiden.",
  "look.why.notPlaced": "Aus der Strichzeichnung ließ sich kein Bild machen.",
  "look.why.unread": "Tesseract konnte das Bild nicht lesen: {why}",
  "look.why.falOffline":
    "fal.ai ist nicht erreichbar ({why}): Prüfe die Internetverbindung.",
  "look.why.falKey":
    "fal.ai nimmt den Schlüssel nicht an: Prüfe ihn in den Einstellungen.",
  "look.why.falNoKey":
    "fal.ai braucht einen eigenen Schlüssel: Speichere ihn in den Einstellungen.",
  "look.why.falCredit":
    "Das Konto des Schlüssels bei fal.ai hat kein Guthaben.",
  "look.why.falStatus": "fal.ai hat mit HTTP {why} geantwortet",
  "look.why.falNone": "fal.ai hat kein Modell gemacht: {why}",
  "look.why.falDownload": "Das Modell ließ sich nicht von fal.ai laden: {why}",
  "look.why.falWrong":
    "Mit der Antwort von fal.ai kann Promptline nichts anfangen: Versuche es später erneut.",
  "model3d.look.failed": "Kein 3D-Modell",
  "cutout.look.cutting": "ISNet stellt das Motiv frei …",
  "cutout.look.cpu": "auf dem Prozessor",
  "cutout.look.done": "Motiv von ISNet freigestellt",
  "cutout.look.failed": "Kein Motiv freigestellt",
  "lines.look.download": "Modell für Strichzeichnungen wird geladen, einmalig",
  "lines.look.drawing": "Das Bild wird als Strichzeichnung gezeichnet …",
  "lines.look.done": "Bild als Strichzeichnung gezeichnet",
  "lines.look.failed": "Keine Strichzeichnung",
  "segment.look.download":
    "SAM zum Freistellen von Objekten wird geladen, einmalig",
  "segment.look.cutting": "SAM stellt das Objekt frei …",
  "segment.look.done": "Objekt von SAM freigestellt",
  "segment.look.failed": "Kein Objekt freigestellt",
  "menu.cutOutObject": "Objekt hier freistellen",
  "text.look.download": "Sprachdaten von Tesseract werden geladen, einmalig",
  "text.look.reading": "Tesseract liest den Text …",
  "text.look.done": "Text von Tesseract gelesen",
  "text.look.none": "Kein Text gefunden",
  "text.look.lines": "Zeilen: {count}",
  "text.look.failed": "Kein Text gelesen",
  "menu.readText": "Text erkennen",
  "words.readText": "OCR, Texterkennung, Text lesen, Buchstaben",
  "chat.localText":
    "Text von {name}, hier auf dem Computer gelesen, ohne Agent und ohne Kontingent:\n\n{text}",
  "chat.localNoText":
    "Tesseract hat in {name} keinen Text gefunden, hier auf dem Computer. Für mehr schreib einfach, was du möchtest.",
  "chat.localDone":
    "{what}, hier auf dem Computer, ohne Agent und ohne Kontingent. Für mehr schreib einfach, was du möchtest.",
  "chat.localVector":
    "{name} ist jetzt eine Vektorzeichnung, hier auf dem Computer gemacht, ohne Agent und ohne Kontingent.",
  "chat.localSize": "{width} × {height} mm.",
  "chat.localRing":
    "Kreise und Geraden sind exakt: Der Ring hat {diameter} mm Durchmesser und ist {ring} mm breit. Alles Freie dazwischen behält seine eigenen Kurven.",
  "chat.localExact":
    "Kreise und Geraden sind exakt. Alles Freie dazwischen behält seine eigenen Kurven.",
  "chat.localManyShapes":
    "Das ist viel für den Laser, wie bei einem Foto: Mach es rückgängig und schreib zuerst „als Strichzeichnung“, oder graviere das Bild, wie es ist.",
  "chat.localOpened":
    "In xTool Studio geöffnet, im Tab „{tab}“, ohne Agent und ohne Kontingent.",
  "chat.localNotOpened": "In xTool Studio wurde nichts geöffnet.",
  "chat.localNameStarts":
    "Das Bildmodell zeichnet den Namen „{name}“ in dein Motiv, {count} {count:Mal|Mal}, ohne den Agenten des Chats. Das beste Bild kommt von selbst an seinen Platz; die anderen bleiben unten in der Diashow.",
  "chat.nameDone":
    "Der Name „{name}“ steht im Motiv, der Rest ist geblieben, wie er war. Bitte lies ihn vor dem Schneiden einmal Buchstabe für Buchstabe.",
  "chat.namePieces":
    "Das Motiv zerfällt jetzt in {count} Teile: Ein Teil des Namens hat keinen Halt. Nimm ein anderes Bild der Diashow oder lass neue zeichnen.",
  "chat.nameNowhere":
    "Keines dieser Bilder ließ sich in das Motiv legen; es ist geblieben, wie es war.",
  "chat.localMarks":
    "Die Platte hat drei Passermarken bekommen, für den Laser oder den Schneider nach dem Druck.",
  "chat.localBeforeStart":
    "Bevor du die Maschine startest: Die Prüfung findet {count} {count:Fehler|Fehler} an {objects}. Wo, zeigt der Bereich Prüfung.",
  "chat.localMirrored":
    "Waagerecht um die gemeinsame Mitte gespiegelt, ohne Agent und ohne Kontingent: {names}.",
  "chat.localAndMore": "{names} und {count} weitere",
  "chat.localMirrorLeft":
    "{count} {count:Objekt|Objekte} der Platte {count:blieb|blieben}, wie {count:es ist|sie sind}: Gesperrtes, Passermarken und was für etwas Echtes steht, etwa eine Klemme.",
  "local.remove_background": "Hintergrund von {name} entfernt",
  "local.draw_as_lines": "{name} als Strichzeichnung gezeichnet",
  "local.make_depth_map": "Tiefenkarte von {name} erstellt",
  "local.add_3d_model": "3D-Modell von {name} gemacht",
  "local.read_text": "Text von {name} gelesen",
  "depth.look.estimating": "Tiefenkarte wird berechnet …",
  "depth.look.drawing": "Das Bildmodell zeichnet die Tiefenkarte …",
  "depth.look.done": "Tiefenkarte erstellt",
  "depth.look.drawn": "Tiefenkarte vom Bildmodell erstellt",
  "depth.look.failed": "Keine Tiefenkarte",
  "depth.look.close": "Schließen",
  "depth.failed.offline":
    "Das Tiefenmodell ließ sich nicht laden: Prüfe die Internetverbindung.",
  "depth.failed.mismatch":
    "Das geladene Tiefenmodell ist beschädigt: Versuche es später erneut.",
  "depth.failed.picture-off":
    "Das Bildmodell ist aus: Wähle unter dem Chat eines, oder erstelle die Tiefenkarte auf diesem Computer.",
  "depth.failed.picture": "Das Bildmodell hat keine erstellt: {why}",
  "depth.failed.gone": "Das Bild ist nicht mehr da.",
  "depth.failed.window": "Das Bild ließ sich nicht lesen.",
  "depth.failed.broke": "Abgebrochen: {why}",
  "hint.depthMap":
    "Eine Tiefenkarte des Bildes in Graustufen für die Reliefgravur erstellen, Nahes weiß und Fernes schwarz, hier auf dem Computer",
  "hint.depthPictureModel":
    "Die Tiefenkarte vom Bildmodell neu zeichnen lassen, an ihrer Stelle",
  "hint.depthLocal":
    "Die Tiefenkarte hier auf dem Computer neu schätzen, an ihrer Stelle",
  "nest.look.series": "Serie mit Namen",
  "nest.look.names": "{made} von {of} Namen",
  "combine.look.title": "Kombiniert Formen",
  "combine.look.pairs": "{done} von {of} Paaren",
  "smooth.look.title": "Glättet Pfade",
  "smooth.look.paths": "{count} {count:Pfad|Pfade}",
  "mosaic.look.title": "Detailfoto",
  "mosaic.look.photos": "{done} von {of} Fotos",
  "mosaic.look.joining": "Fügt die {of} Fotos zusammen",
  "mosaic.look.stop": "Detailfoto abbrechen (Esc)",
  "fits.counting": "Zählt, wie viele noch passen …",
  "fits.count": "Passt noch {count}×",
  "fits.capped": "Passt noch {count}× oder mehr",
  "fits.none": "Passt nicht mehr",
  "fits.place": "Platzieren",
  "fits.hint":
    "Kopien der Auswahl, so viele auf das freie Material neben das Vorhandene passen, mit dem Abstand des Verschachtelns: das Material, das die Kamera fand, sonst die Arbeitsfläche",
  "chat.thinking": "Claude Code arbeitet …",
  "chat.thinkingNow": "Denkt nach",
  "chat.thought": "Gedanken",
  "chat.stopped": "Der Agent hat aufgehört, bevor er fertig war.",
  "chat.saidDone": "Der Agent ist fertig.",
  "chat.saidPictures": "{count} {count:Bild|Bilder} im Chat.",
  "chat.saidFile": "Die Datei {name} liegt im Chat.",
  "chat.notStarted": "{agent} ist nicht gestartet: {reason}.",
  "chat.ended": "{agent} endete mit {code}.",
  "chat.noServer":
    "Der Chat erreicht die Zeichnung nicht, weil der MCP-Server von Promptline nicht gestartet ist: {reason}",
  "chat.brokeOff": "Diese Nachricht ist abgebrochen: {why}",
  "chat.endedWith": "{agent} endete mit {code}: {detail}.",
  "chat.need.claude.missing":
    "Der Chat braucht Claude Code, das auf diesem Computer fehlt oder nicht gefunden wurde. Die Einrichtung installiert es.",
  "chat.need.claude.signed-out":
    "Claude Code ist nicht angemeldet. Melde dich einmal mit deinem Abo von Claude an und sende die Nachricht dann noch einmal.",
  "chat.need.claude.outdated":
    "Dieses Claude Code ist zu alt für den Chat. Aktualisiere es und sende die Nachricht dann noch einmal.",
  "chat.need.codex.missing":
    "ChatGPT im Chat braucht Codex, das auf diesem Computer fehlt oder nicht gefunden wurde.",
  "chat.need.codex.signed-out":
    "Codex ist nicht angemeldet. Melde dich einmal mit deinem ChatGPT an und sende die Nachricht dann noch einmal.",
  "chat.need.codex.outdated":
    "Dieses Codex ist zu alt für den Chat. Aktualisiere es im Terminal mit codex update oder seine App und sende die Nachricht dann noch einmal.",
  "chat.openSetup": "Chat einrichten …",
  "chat.sessionAnew":
    "{agent} hat seine eigenen Notizen zu diesem Chat nicht mehr; es behält sie etwa einen Monat und nur auf einem Computer. Es liest die Nachrichten neu und macht weiter.",
  "chat.serviceRetry":
    "Der Dienst von {agent} antwortet nicht. Neuer Versuch {attempt} von {most} …",
  "chat.serviceWait":
    "{agent} erreicht seinen Dienst nicht. Es geht weiter, sobald das Netz wieder da ist …",
  "chat.compacting":
    "Der Chat ist lang geworden: {agent} fasst ihn zusammen, um weiterzumachen. Das dauert einen Moment …",
  "chat.fileGone":
    "{files}: verschoben, gelöscht oder geändert, seit du die Datei angehängt hast. Deine Nachricht wartet im Feld: Sende sie ohne die Datei, oder häng sie neu an.",
  "chat.attach": "Dateien anhängen",
  "chat.removeFile": "{name} entfernen",
  "chat.tooManyFiles": "Höchstens {count} Dateien gehen mit einer Nachricht.",
  "chat.filesTooLarge":
    "Die Dateien einer Nachricht haben zusammen höchstens {size} MB.",
  "chat.leftOutKind":
    "Nur Bilder, PDFs, Text, 3D-Modelle und Projekte von xTool Studio gehen mit einer Nachricht, etwa PNG, JPEG, PDF, AI, SVG, DXF, TXT, STL oder XS.",
  "chat.leftOutLarge": "Eine Datei hat höchstens {size} MB.",
  "chat.leftOut": "Nicht dabei: {names}.",
  "chat.andMore": "{names} und {count} weitere",
  "chat.noFile": "Eine Datei kam ohne ihren Namen oder ihren Inhalt.",
  "chat.fileKind":
    "{name} kann nicht mit einer Nachricht gehen: nur Bilder, PDFs und Text, etwa PNG, JPEG, PDF, SVG, DXF oder TXT.",
  "chat.fileTooLarge": "{name} ist größer als {size} MB.",
  "chat.tool.get_document": "Dokument lesen",
  "chat.tool.get_feature_tree": "Aufbau lesen",
  "chat.tool.render_preview": "Die Zeichenfläche ansehen",
  "chat.tool.follow_side": "Ein Objekt an einer Seite halten",
  "chat.tool.add_shape": "Form hinzufügen",
  "chat.tool.update_object": "Objekt ändern",
  "chat.tool.transform_objects": "Skalieren, spiegeln oder drehen",
  "chat.tool.remove_objects": "Objekte entfernen",
  "chat.tool.add_layer": "Ebene hinzufügen",
  "chat.tool.update_layer": "Ebene ändern",
  "chat.tool.set_artboard": "Arbeitsfläche festlegen",
  "chat.tool.set_cup": "Arbeitsfläche um einen Becher legen",
  "chat.tool.set_crystal": "Kristallblock festlegen",
  "chat.tool.place_in_crystal": "Im Kristall platzieren",
  "chat.tool.add_3d_model": "3D-Modell in den Kristall setzen",
  "chat.tool.turn_3d_model": "3D-Modell drehen",
  "chat.tool.render_crystal": "Kristall ansehen",
  "chat.tool.export_crystal": "Kristall für xTool Studio exportieren",
  "chat.tool.show_crystal": "Kristall in 3D zeigen",
  "chat.tool.list_machines": "Maschinen auflisten",
  "chat.tool.read_history": "Verlauf lesen",
  "chat.tool.undo": "Rückgängig",
  "chat.tool.redo": "Wiederholen",
  "chat.tool.checkpoint": "Zwischenstand merken",
  "chat.tool.restore_checkpoint": "Zu einem Zwischenstand zurück",
  "chat.tool.list_checkpoints": "Zwischenstände auflisten",
  "chat.tool.note_progress": "Stand der Aufgabe notieren",
  "chat.tool.update_shape": "Zahlen einer Form ändern",
  "chat.tool.get_view": "Ansicht lesen",
  "chat.tool.set_view": "Ansicht ändern",
  "chat.tool.select_objects": "Objekte auswählen",
  "chat.tool.duplicate_objects": "Objekte duplizieren",
  "chat.tool.stack_objects": "Objekte anordnen",
  "chat.tool.save_project": "Projekt speichern",
  "chat.tool.save_machine": "Eigene Maschine sichern",
  "chat.tool.place_on_material": "Aufs Material legen",
  "chat.tool.export_file": "Datei exportieren",
  "chat.tool.run_tools": "Mehrere Schritte auf einmal",
  "chat.batch": "Mehrere Schritte auf einmal: {label}",
  "layers.objects": "{count} {count:Objekt|Objekte}",
  "layers.show": "{name} einblenden",
  "layers.hide": "{name} ausblenden",
  "layers.lock": "{name} sperren",
  "layers.unlock": "{name} entsperren",
  "layers.rename": "Doppelklick zum Umbenennen",
  "layers.process": "Der Prozess von {name}",
  "layers.delete": "{name} mit seinen Objekten löschen",
  "layers.material": "Material …",
  "layers.laserHint":
    "Was der Laser auf dieser Ebene macht, das nach xTool Studio geht: auf dem X1 die Werte, die xTool Studio für sein Modul zeigt",
  "layers.power": "Leistung",
  "layers.speed": "Tempo",
  "layers.passes": "Durchgänge",
  "layers.lines": "Linien",
  "layers.dpi": "Auflösung",
  "layers.dot": "Punktdauer",
  "layers.powerOf": "Leistung von {name}",
  "layers.speedOf": "Geschwindigkeit von {name}",
  "layers.passesOf": "Durchgänge von {name}",
  "layers.linesOf": "Linien pro cm von {name}",
  "layers.dpiOf": "DPI von {name}",
  "layers.dotOf": "Punktdauer von {name}",
  "layers.beamOf": "Strahlausgabe von {name}",
  "layers.beamHint":
    "Wie der X1 den Strahl führt: schwingend für kleine Muster, vertikal für große Flächen",
  "layers.beam.swing": "Schwingend",
  "layers.beam.vertical": "Vertikal",
  "refused.laser":
    "Leistung 1 bis 100 %, Geschwindigkeit 0,1 bis 1000 mm/s, 1 bis 50 Durchgänge, 1 bis 800 Linien pro cm, 1 bis 1270 DPI, 40 bis 3000 µs Punktdauer.",
  "refused.kerf": "Eine Fuge ist 0 bis {most} mm breit.",
  "refused.c1": "Diesen Wert nimmt der C1 nicht.",
  "refused.material": "Das Material passt nicht",
  "layers.add": "Neue Ebene",
  "layers.new": "Ebene {number}",
  "layers.copyOf": "{name} Kopie",
  "layers.selectObjects": "Ihre Objekte auswählen",
  "layers.duplicate": "Ebene duplizieren",
  "layers.mergeDown": "Mit der Ebene darunter zusammenführen",
  "layers.renameIt": "Ebene umbenennen …",
  "layers.up": "Ebene nach oben",
  "layers.down": "Ebene nach unten",
  "inspector.lengths": "Länge der Wege",
  "inspector.time": "Laufzeit",
  "inspector.sticker": "Sticker",
  "inspector.stickerHint":
    "Druckt die Auswahl und schneidet ihre Kontur im Abstand, um eine Gruppe nur eine, für den C1 oder einen Drucker mit Passermarken",
  "sticker.layer": "Schnitt",
  "scanCut.title": "Scan-Schnitt",
  "photoCut.title": "Foto-Schnitt",
  "bed.holderName": "Halter",
  "bed.outlineName": "Umriss Stück",
  "scanCut.line": "Linie",
  "inspector.weeding": "Entgittern …",
  "inspector.weedingHint":
    "Ein Rahmen um die Auswahl und Linien zwischen ihren Teilen, auf der Ebene, die sie schneidet, damit sich die Folie drumherum in Stücken abziehen lässt",
  "weeding.title": "Entgittern",
  "weeding.margin": "Abstand",
  "weeding.lines": "Linien",
  "weeding.across": "Waagerecht",
  "weeding.down": "Senkrecht",
  "weeding.both": "Beides",
  "weeding.hint":
    "Die Linien laufen zwischen den Teilen von Rahmen zu Rahmen und enden im Abstand vor jedem Teil.",
  "weeding.make": "Hinzufügen",
  "weeding.refused":
    "Der Abstand ist eine Zahl in mm über 0 und höchstens {most}.",
  "weeding.groupName": "Entgittern",
  "weeding.frameName": "Entgitterrahmen",
  "weeding.linesName": "Entgitterlinien",
  "inspector.stickerSheet": "Stickerbogen …",
  "inspector.stickerSheetHint":
    "Füllt einen Bogen mit Kopien des gewählten Stickers, so viele wie passen",
  "inspector.peelTabs": "Abziehlasche hinzufügen",
  "inspector.peelTabsHint":
    "Gibt den gewählten Formen eine kleine Lasche zum Abziehen, mit einem Halbschnitt über ihrem Ansatz",
  "stickerSheet.title": "Stickerbogen",
  "stickerSheet.size": "Bogen",
  "stickerSheet.size.a4": "A4 (210 × 297 mm)",
  "stickerSheet.size.a5": "A5 (148 × 210 mm)",
  "stickerSheet.size.c1": "Matte des C1 (304,8 mm)",
  "stickerSheet.size.custom": "Eigene Größe",
  "stickerSheet.width": "Breite",
  "stickerSheet.height": "Höhe",
  "stickerSheet.gap": "Abstand",
  "stickerSheet.cut": "Schnitt",
  "stickerSheet.cut.through": "Durchschneiden (einzeln)",
  "stickerSheet.cut.kiss": "Halbschnitt auf dem Bogen",
  "stickerSheet.peel": "Abziehhilfe",
  "stickerSheet.peel.none": "Keine",
  "stickerSheet.peel.tab": "Abziehlasche",
  "stickerSheet.peel.border": "Abziehrand",
  "stickerSheet.border": "Rand",
  "stickerSheet.marks": "Passermarken",
  "stickerSheet.hint.tab":
    "Jeder Sticker wird samt Trägerpapier ausgeschnitten, mit einer kleinen Lasche zum Abziehen und einem Halbschnitt über ihrem Ansatz, der zuerst geschnitten wird. Teste beide Tiefen mit einem Testschnitt am C1.",
  "stickerSheet.hint.border":
    "Jeder Sticker wird zuerst auf seiner Kontur im Halbschnitt geschnitten, dann im Abstand des Rands samt Trägerpapier ausgeschnitten. Am einfachsten entgitterst du zuerst den Rand.",
  "stickerSheet.hint.none":
    "Jeder Sticker wird samt Trägerpapier ausgeschnitten: ein loses Stück, das du abziehst, wenn du es brauchst.",
  "stickerSheet.hint.kiss":
    "Die Sticker werden auf dem Bogen im Halbschnitt geschnitten, das Trägerpapier bleibt ganz; danach wird der Rand des Bogens um sie herum durchgeschnitten.",
  "stickerSheet.make": "Füllen",
  "stickerSheet.refused":
    "Eine eigene Größe hat {least} bis {most} mm je Seite, der Abstand mehr als 0 und höchstens {gap} mm, ein Abziehrand mehr als 0 und höchstens {border} mm.",
  "stickerSheet.sticker": "Sticker",
  "stickerSheet.frame": "Bogenrand",
  "peel.kissLayer": "Halbschnitt",
  "peel.throughLayer": "Durchschnitt",
  "peel.kiss": "Halbschnitt",
  "peel.border": "Abziehrand",
  "peel.refused": "Keine Abziehlasche passt",
  "peel.refusedDetail":
    "Eine Lasche braucht eine Ecke oder einen Rand der Form, der 1 mm Abstand zu den anderen Schnitten hat.",
  "menu.registration": "Passermarken",
  "registration.layer": "Passermarken",
  "dimension.add": "Bemaßen",
  "dimension.hint":
    "Breite oben und Höhe links als Maßlinien, Hilfslinien, die kein Export mitnimmt",
  "dimension.layer": "Bemaßung",
  "dimension.remove": "Bemaßung entfernen",
  "dimension.removeHint": "Entfernt die Maßlinien der Auswahl wieder",
  "inspector.cutOrder": "Schnittreihenfolge optimieren",
  "inspector.cutOrderHint":
    "Schneidet die Löcher eines Teils vor dem Teil und fährt von jedem zum nächstgelegenen",
  "box.part.bottom": "Boden",
  "box.part.lid": "Deckel",
  "box.part.front": "vorne",
  "box.part.back": "hinten",
  "box.part.left": "links",
  "box.part.right": "rechts",
  "layers.ownProcess":
    "Das macht die Maschine mit dem Objekt, was auch immer seine Ebene macht",
  "chat.you": "Du:",
  "chat.answer": "Antwort:",
  "chat.options": "Chat und Bilder",
  "chat.optionsHint": "Wer im Chat antwortet und wie er Bilder macht",
  "chat.optionsChat": "Chat",
  "chat.optionsPictures": "Bilder",
  "chat.optionsModel": "Modell",
  "chat.optionsPace": "Tempo",
  "chat.optionsStyle": "Stil",
  "chat.noPictures": "Keine Bilder",
  "inspector.machine": "Maschine",
  "inspector.material": "Material",
  "inspector.chooseMaterial": "Wählen …",
  "inspector.ownSize": "Keine: eigene Größe",
  "settings.groups": "Gruppen der Einstellungen",
  "settings.find": "Einstellung suchen",
  "settings.none": "Keine Einstellung hat diese Worte.",
  "note.close": "Hinweis schließen",
  "note.unlock": "Entsperren",
  "note.unlockLayer": "Ebene entsperren",
  "note.allLocked":
    "Alle Ebenen sind gesperrt, deshalb lässt sich nirgends zeichnen.",
  "note.layerLocked":
    "Die Ebene {name} ist gesperrt, mit allem, was darauf liegt.",
  "note.locked": "{name} ist gesperrt.",
  "refusedStep.tab":
    "Ein anderer Tab kam nach vorn, bevor der Schritt fertig war; er wurde nicht gemacht.",
  "refusedStep.gone":
    "Das Objekt gibt es nicht mehr, die Zeichnung bleibt, wie sie ist.",
  "refusedStep.formula":
    "Eine Formel oder ein Parameter lässt den Wert nicht zu, die Zeichnung bleibt, wie sie ist.",
  "refusedStep.constraint":
    "Eine Beziehung hält die Form, wie sie ist. Der Inspektor zeigt sie und kann sie lösen.",
  "refusedStep.other":
    "Das geht mit dieser Zeichnung nicht, sie bleibt, wie sie ist.",
  "job.title": "Das macht die Maschine",
  "job.values": "{power} %, {speed} mm/s",
  "job.noMaterial":
    "Es ist kein Material gewählt, also fehlen Leistung und Geschwindigkeit: xTool Studio würde mit 1 % bei 20 mm/s beginnen.",
  "job.noValues":
    "Ohne Leistung und Geschwindigkeit: {layers}. Wähl das Material noch einmal oder gib sie an der Ebene ein.",
  "job.choose": "Material wählen",
  "work.laser": "Laser",
  "work.cutter": "Plotter",
  "work.printer": "Drucker",
  "work.machine": "Maschine",
  "work.nothing": "Nichts",
  "work.hint":
    "Was die Maschine mit der Auswahl macht; sie kommt dafür auf die passende Ebene",
  "work.values": "{layer}: {power} %, {speed} mm/s",
  "work.layer": "Ebene {layer}",
  "work.layerHint": "Zeigt die Ebene, die Leistung und Tempo vorgibt",
  "work.noMaterial": "Noch ohne Leistung und Tempo: Material wählen",
  "work.materialHint":
    "Zeigt die Materialien: Das gewählte setzt Leistung und Tempo jeder Ebene",
  "process.cut": "Schneiden",
  "process.score": "Ritzen",
  "process.engrave-vector": "Gravieren",
  "process.engrave-raster": "Rastergravur",
  "process.print-and-cut": "Drucken & schneiden",
  "process.print": "Drucken",
  "inspector.hint": "Wähle ein Objekt aus, um seine Eigenschaften zu sehen.",
  "inspector.objects": "{count} Objekte",
  "inspector.size": "{width} × {height} mm",
  "inspector.sizeOn": "{width} × {height} mm · {machine}",
  "inspector.cupNarrower":
    " · am schmalen Ende {narrow} % schmaler, was die Bildkorrektur von xTool Studio ausgleicht",
  "inspector.sizeApart": "{width} × {height} mm · {gap} mm Abstand",
  "inspector.sizeOverlap": "{width} × {height} mm · überlappend",
  "inspector.saveMachine": "Als meine Maschine sichern",
  "inspector.removeMachine": "Meine Maschine entfernen",
  "machine.ownName": "Meine Maschine {width} × {height}",
  "inspector.artboard": "Arbeitsfläche",
  "inspector.artboardHint":
    "Die Arbeitsfläche ist das Material und die Seite des Exports. Die Fläche drumherum ist unbegrenzt.",
  "inspector.plateHint":
    "Jede Platte ist ein eigener Auftrag, auf der Maschine, auf der sie gemacht wird. Platte 1 ist die Arbeitsfläche, deren Maschine jede Platte ohne eigene folgt.",
  "inspector.plateLikeFirst": "Wie Platte 1",
  "inspector.backOf": "die Rückseite von Platte {at}",
  "inspector.twoSided": "Beidseitig gravieren",
  "inspector.turnSideways": "Seitlich wenden",
  "inspector.turnUpsideDown": "Kopfüber wenden",
  "inspector.alignJig": "Schablone",
  "inspector.alignFrame": "Rahmen",
  "inspector.oneSide": "Nur eine Seite",
  "inspector.swap": "Hoch ⇄ quer",
  "inspector.fit": "An Inhalt anpassen ({margin} mm Rand)",
  "field.artboardWidth": "B",
  "field.artboardHeight": "H",
  "field.machineName": "Maschine",
  "field.machineFinest": "Feinstes Detail",
  "field.machineLines": "Linien je mm",
  "kind.rect": "Rechteck",
  "kind.ellipse": "Ellipse",
  "kind.path": "Pfad",
  "kind.text": "Text",
  "kind.image": "Bild",
  "field.x": "X",
  "field.y": "Y",
  "field.width": "B",
  "field.height": "H",
  "field.roundDiameter": "Ø",
  "field.cornerRadius": "Eckenradius",
  "field.fill": "Füllung",
  "field.stroke": "Kontur",
  "field.strokeWidth": "Konturstärke",
  "field.rotation": "Winkel",
  "inspector.none": "Keine",
  "inspector.mixed": "Verschieden",
  "inspector.choose": "{field} wählen",
  "inspector.picker": "{field}",
  "inspector.more": "Weitere Farben …",
  "refused.color": "Eine Farbe ist #rrggbb oder #rgb, oder leer für keine.",
  "refused.length":
    "Eine Länge ist eine Zahl in mm, etwa {example}, eine Rechnung, etwa 90/2, oder eine Zahl in cm oder Zoll, etwa 9 cm.",
  "refused.number": "Hier passt nur eine Zahl, etwa {example}.",
  "refused.stroke": "Eine Kontur ist 0 mm breit oder mehr.",
  "refused.corners": "Ecken sind 0 mm rund oder mehr.",
  "refused.size": "Eine Größe ist mehr als 0 mm.",
  "refused.cup":
    "Ein Becher misst {low} bis {high} mm im Durchmesser, und sein Griff nimmt {none} bis {most} Grad ein.",
  "menu.undo": "Rückgängig",
  "menu.redo": "Wiederholen",
  "menu.cut": "Ausschneiden",
  "menu.copy": "Kopieren",
  "menu.refer": "Als Verweis zum Chat hinzufügen",
  "menu.paste": "Einfügen",
  "menu.pasteInPlace": "An Originalposition einfügen",
  "menu.duplicate": "Duplizieren",
  "menu.exportSelection": "Auswahl exportieren …",
  "menu.delete": "Löschen",
  "menu.copyStyle": "Stil kopieren",
  "menu.pasteStyle": "Stil einfügen",
  "menu.front": "In den Vordergrund",
  "menu.forward": "Schrittweise nach vorne",
  "menu.backward": "Schrittweise nach hinten",
  "menu.back": "In den Hintergrund",
  "menu.flipHorizontal": "Horizontal spiegeln",
  "menu.flipVertical": "Vertikal spiegeln",
  "check.title": "Für die Maschine prüfen",
  "check.ready": "Bereit",
  "check.look": "zu prüfen",
  "check.ok": "Bereit für xTool Studio: nichts zu beheben.",
  "check.outside":
    "{count} {count:Objekt ragt|Objekte ragen} über die Arbeitsfläche hinaus: Schieb {count:es|sie} ganz darauf oder mach die Arbeitsfläche größer.",
  "check.off-material":
    "{count} {count:Objekt liegt|Objekte liegen} neben dem Material im Laser oder über einem Loch oder einer Brandstelle darin: Schieb {count:es|sie} dorthin, wo das Material heil ist.",
  "check.open-cut":
    "{count} {count:offener Pfad|offene Pfade} zum Schneiden: Was {count:er|sie} {count:umfährt|umfahren}, bleibt im Blatt. Schließ {count:ihn|sie} oder ritz {count:ihn|sie}, wenn {count:er nur eine Linie ist|sie nur Linien sind}.",
  "check.duplicate":
    "{count} Objekte liegen aufeinander: Die Maschine arbeitet dort doppelt. Behalte von jedem nur eins.",
  "check.tiny":
    "{count} {count:Teil zum Schneiden ist|Teile zum Schneiden sind} kleiner als 0,5 mm und {count:verbrennt|verbrennen}: Mach {count:es|sie} größer oder lösch {count:es|sie}.",
  "check.falls-through":
    "{count} {count:Teil|Teile} zum Schneiden {count:fällt|fallen} durch die Waben deines Betts von {size} mm oder {count:stellt|stellen} sich darin auf, wo der Kopf dagegenfährt: Halt {count:es|sie} mit Haltestegen oder leg eine Platte darunter.",
  "check.text":
    "{count} {count:Text ohne Kontur fehlt|Texte ohne Kontur fehlen} im Export, weil {count:seine|ihre} Schrift hier fehlt: Wähl eine andere Schrift.",
  "check.no-process":
    "Die Ebene „{layer}“ hat für {count} {count:Objekt|Objekte} keinen Prozess, also entsteht nichts daraus: Wähl einen in den Ebenen.",
  "check.hidden":
    "Die Ebene „{layer}“ ist ausgeblendet: {count:Ihr|Ihre} {count} {count:Objekt fehlt|Objekte fehlen} im Export.",
  "check.coarse":
    "{count} {count:Bild|Bilder} mit nur {size} dpi in {count:seiner Größe: Es wird|ihrer Größe: Sie werden} unscharf graviert oder gedruckt. Der Inspektor vergrößert {count:es|sie} scharf.",
  "check.wide-line":
    "{count} {count:Linie zum Gravieren ist|Linien zum Gravieren sind} {size} mm breit oder breiter gezeichnet: Der Laser graviert {count:sie|jede} so dünn wie sein Strahl. „Kontur in Fläche“ macht {count:eine Fläche|Flächen} daraus.",
  "check.light-area":
    "{count} weiße oder helle {count:Fläche|Flächen} zum Gravieren {count:brennt|brennen} wie jede dunkle: Der Laser geht nach der Ebene, nicht nach der Farbe.",
  "check.picture-line":
    "{count} {count:Bild soll|Bilder sollen} geschnitten oder geritzt werden, woraus die Maschine nichts macht: {count:Es braucht|Sie brauchen} eine Ebene, die graviert oder druckt.",
  "check.off-blank":
    "{count} {count:Objekt|Objekte} auf einer beidseitigen Platte {count:liegt|liegen} neben dem Rohling: Gewendet {count:landet es|landen sie} auf dem Blatt darum oder auf der Unterlage.",
  "check.too-large":
    "{count} {count:Teil ist|Teile sind} größer als der Arbeitsbereich ({machine}): Teile {count:es|sie} in Stücke, die zusammenpassen, oder mach {count:es|sie} kleiner.",
  "check.artboard": "Arbeitsfläche",
  "check.beyond-machine":
    "{count} {count:Objekt ragt|Objekte ragen} über den Arbeitsbereich des {machine} hinaus: Schieb {count:es|sie} hinein oder auf eine eigene Platte.",
  "check.not-offered":
    "{count} {count:Objekt hat|Objekte haben} den Prozess „{process}“, den der {machine} nicht bietet: Wähl einen anderen.",
  "check.double-line":
    "{count} {count:Objekt hat|Objekte haben} Linien aufeinander, die die Maschine doppelt abfährt: Behalte eine davon oder schieb die Teile auseinander.",
  "check.crossing":
    "{count} {count:Objekt|Objekte} zum Schneiden {count:hat|haben} Konturen, die sich überschneiden: Die Teile fallen in Stücken heraus. Schieb sie auseinander oder vereinige sie; bei den Buchstaben eines Textes macht das „Verbinden“.",
  "check.too-fine":
    "{count} {count:Teil zum Schneiden hat|Teile zum Schneiden haben} Details oder Abstände unter {size} mm, die der Laser wegbrennt: Mach {count:es|sie} größer oder zeichne die Details breiter.",
  "check.mark-on-cut":
    "{count} {count:Text oder Markierung läuft über den Rand des Teils|Texte oder Markierungen laufen über den Rand ihres Teils} oder über ein Loch, wo der Schnitt {count:ein Stück davon wegnimmt: Verschieb das ganz auf das Teil oder mach es kleiner|ihnen ein Stück wegnimmt: Verschieb sie ganz auf das Teil oder mach sie kleiner}.",
  "check.thin-web":
    "{count} {count:Steg|Stege} zwischen den Schnitten eines Teils {count:ist|sind} schmaler als {size} mm, etwa zwischen einem Loch und dem Rand: {count:Er bricht oder brennt|Sie brechen oder brennen} durch. Schieb die Schnitte auseinander oder mach das Loch kleiner.",
  "check.pin-tight":
    "{count} {count:Loch oder Schlitz ist|Löcher oder Schlitze sind} kleiner als das Teil darin, das {size} mm ins Material ragt: Es geht nicht hinein oder sprengt das Teil. Vergrößere {count:das Loch oder den Schlitz|die Löcher oder Schlitze}.",
  "check.pin-loose":
    "{count} {count:Loch|Löcher} füllt das Teil darin nur zu {size} %: Es dreht sich lose oder greift nicht.",
  "check.slot-loose":
    "{count} {count:Schlitz oder Lücke ist|Schlitze oder Lücken sind} {size} mm breiter als die Platte oder der Finger darin: Die Verbindung wackelt.",
  "check.mark-covered":
    "{count} {count:Markierung ist|Markierungen sind} im zusammengebauten Stück zu {size} % von einem anderen Teil verdeckt: Verschieb die Markierung an eine freie Stelle ihrer Fläche oder das Teil.",
  "check.mark-facing-in":
    "{count} {count:Markierung liegt|Markierungen liegen} auf der Seite ihres Teils, die ins zusammengebaute Stück zeigt, während man seine andere Seite sieht: Dreh das Teil um oder setz die {count:Markierung|Markierungen} auf seine Rückseite.",
  "check.mark-upside-down":
    "{count} {count:Text oder Bild steht|Texte oder Bilder stehen} an einer Wand des zusammengebauten Stücks auf dem Kopf: Dreh {count:es|sie} um 180°.",
  "check.mark-sideways":
    "{count} {count:Text oder Bild liegt|Texte oder Bilder liegen} an einer Wand des zusammengebauten Stücks auf der Seite: Richte {count:es|sie} auf.",
  "check.mark-unreadable":
    "{count} {count:Text oder Bild|Texte oder Bilder} auf einer liegenden Fläche des zusammengebauten Stücks liest man von einer Seite, die die Teile ringsum verdecken: Dreh {count:es so, dass man es|sie so, dass man sie} von dort liest, wo man {count:es|sie} sieht.",
  "check.mark-across":
    "{count} {count:Text oder Bild|Texte oder Bilder} auf einer liegenden Fläche des zusammengebauten Stücks liest man quer zu den übrigen: Dreh {count:es so, dass man es|sie so, dass man sie} wie die anderen liest.",
  "check.reserved":
    "{count} {count:Objekt liegt|Objekte liegen} auf einer freigehaltenen Fläche oder näher als {size} mm daran: Schieb {count:es|sie} weg.",
  "check.overlap":
    "{count} {count:Teil liegt auf einem anderen|Teile liegen übereinander}: Schieb sie auseinander.",
  "check.too-close":
    "{count} {count:Teil zum Schneiden liegt|Teile zum Schneiden liegen} näher als {size} mm an einem anderen, wo sie ineinander brennen: Schieb sie auseinander.",
  "check.source": "In der Vorlage",
  "check.sourceHint":
    "War schon so in der Datei oder Vorlage, die eingefügt wurde",
  "check.fix.duplicate": "Doppelte entfernen",
  "check.fix.double-line": "Doppelte entfernen",
  "check.fix.falls-through": "Mit Haltestegen halten",
  "check.fix.too-large": "In Stücke teilen",
  "check.fix.open-cut": "{count:Kontur|Konturen} schließen",
  "check.fix.slots": "Schlitze auf {size} mm bringen",
  "check.accept": "Passt so",
  "check.accepted": "{count} {count:Befund|Befunde} als in Ordnung markiert.",
  "check.restore": "Wieder zeigen",
  "check.place": "Stelle {at} von {of}",
  "gradient.title": "Farbverlauf",
  "gradient.none": "Keiner",
  "gradient.solid": "Farbe",
  "gradient.linear": "Linear",
  "gradient.radial": "Radial",
  "gradient.stop": "{color} bei {offset} %",
  "gradient.color": "Farbe der Markierung",
  "gradient.remove": "Farbe entfernen",
  "gradient.reverse": "Umkehren",
  "gradient.hint":
    "Ein Klick auf den Balken fügt eine Farbe hinzu; ziehe eine Markierung, um sie zu verschieben.",
  "menu.editPoints": "Punkte bearbeiten",
  "menu.breakApart": "Zerlegen",
  "menu.fillHoles": "Löcher füllen",
  "menu.fillHoleHere": "Dieses Loch füllen",
  "menu.removeSubpathHere": "Diesen Teil entfernen",
  "menu.join": "Pfade verbinden",
  "menu.normalizePaths": "Pfade bereinigen",
  "menu.smoothPaths": "Pfade glätten",
  "menu.exactPaths": "Kreise und Geraden exakt machen",
  "exact.none":
    "In der Auswahl ist kein Ring, kein Balken und kein rundes Loch, dessen Kante exakt werden könnte.",
  "menu.removeBackground": "Hintergrund entfernen",
  "menu.compareEngraving": "Rastermethoden vergleichen …",
  "menu.series": "Serie mit Namen …",
  "menu.nameInDesign": "Name im Motiv …",
  "menu.namesList": "Namen aus einer Liste …",
  "menu.peelTabs": "Abziehlasche hinzufügen",
  "menu.fingerBox": "Box mit Fingerzinken …",
  "menu.mechanism": "Scharnier, Riegel oder Schloss …",
  "menu.livingHinge": "Biegescharnier für eine Biegung …",
  "menu.stretch": "Strecken …",
  "menu.keepSlots": "Schlitze anpassen oder skalieren …",
  "menu.assemble": "In 3D zusammensetzen",
  "menu.foldingBox": "Faltschachtel …",
  "menu.card": "Grußkarte …",
  "menu.envelope": "Briefumschlag …",
  "menu.qrCode": "QR-Code …",
  "menu.barcode": "Barcode …",
  "menu.stamp": "Als Stempel …",
  "menu.cakeTopper": "Tortenstecker …",
  "menu.icon": "Icon …",
  "menu.template": "Meine Vorlagen …",
  "menu.testGrid": "Materialtest …",
  "series.title": "Serie mit Namen",
  "series.make": "Serie erstellen",
  "series.cancel": "Abbrechen",
  "order.menu": "Auftrag vorbereiten …",
  "order.title": "Auftrag vorbereiten",
  "order.hint":
    "Die Auswahl, sonst die ganze Zeichnung, ist das Design. Eine Zeile je Bestellung: Spalten mit dem Namen eines Platzhalters füllen die Texte, eine Spalte Anzahl sagt, wie viele. Die Platten haben die Größe der Arbeitsfläche; jede wird als Datei für xTool Studio gespeichert.",
  "order.fields": "Platzhalter: {fields}",
  "order.noFields":
    "Das Design hat keinen Platzhalter wie {Name}: Jede Zeile macht ein Stück, oder so viele, wie ihre Spalte Anzahl sagt.",
  "order.rows": "Bestellungen",
  "order.load": "CSV laden …",
  "order.each": "Stück je Zeile",
  "order.gap": "Abstand (mm)",
  "order.turn": "Drehen erlaubt",
  "order.close": "Schließen",
  "order.save": "xTool-Dateien speichern …",
  "order.copies": "Stück",
  "order.plates": "Platten",
  "order.time": "Laserzeit",
  "order.price": "Preis",
  "order.priceEach": "{total} ({each} je Stück)",
  "order.noPrice": "keiner: keine Ebene wird gelasert",
  "order.plate": "Platte {at}: {copies} Stk., {time}",
  "order.left":
    "{count} passen auf keine Platte von {size} und fehlen: Vergrößere die Arbeitsfläche oder verkleinere das Design.",
  "order.nothing":
    "Es gibt nichts zu fertigen: Zeichne oder wähle ein Design und bestelle mindestens ein Stück.",
  "order.tooMany": "Ein Auftrag macht höchstens {max} Stück auf einmal.",
  "order.tooLarge": "Das Design ist größer als eine Platte von {size}.",
  "order.notDrawn":
    "Noch nicht ins Motiv gezeichnet: {names}. „Namen aus einer Liste …“ zeichnet sie.",
  "order.drawnFields":
    "Die Spalte Name nimmt die Namen, die ins Motiv gezeichnet sind.",
  // Ein Teil, das größer als die Maschine ist, in Stücke geteilt, die zusammenpassen.
  "split.title": "In Stücke teilen",
  "split.hint":
    "{name} ist {width} × {height} mm groß, größer als ein Stück sein darf. Zieh eine Naht dorthin, wo sie dir passt; die Stücke fügen sich wieder zusammen.",
  "split.preview": "Das Teil mit seinen Nähten und den Nummern seiner Stücke",
  "split.seam": "Naht {id}, {at} mm von {side}",
  "split.side.left": "links",
  "split.side.top": "oben",
  "split.joint": "Verbindung",
  "split.joint.puzzle": "Runde Nasen, halten ohne Kleber",
  "split.joint.dovetail": "Schwalbenschwänze, halten ohne Kleber",
  "split.joint.fingers": "Finger, zum Kleben",
  "split.joint.straight": "Gerade, zum Kleben",
  "split.width": "Größtes Stück, Breite",
  "split.height": "Größtes Stück, Höhe",
  "split.widthHint":
    "Was auf das Bett passt ({machine}), abzüglich des Rands; kleiner, wenn die Stücke in ein Paket sollen",
  "split.kerf": "Fuge",
  "split.kerfHint":
    "Was der Laser wegbrennt: Jede Kante einer Naht gleicht die Hälfte davon aus, damit die Stücke stramm sitzen",
  "split.kerfOnExport":
    "Die Ebene {layer} hat eine Fuge, die der Export ausgleicht; die Nähte gleichen sie nicht noch einmal aus.",
  "split.summary":
    "{pieces} Stücke von höchstens {width} × {height} mm, {seams} {seams:Naht|Nähte}.",
  "split.make": "Teilen",
  "split.done": "In Stücke geteilt, die zusammenpassen.",
  "split.other": "Andere Nähte …",
  "split.changed":
    "Die Zeichnung hat sich geändert, während ihre Bilder geschnitten wurden; es wurde nichts geteilt. Versuch es noch einmal.",
  "split.larger": "{name} passt nicht auf die Maschine.",
  "split.warning":
    "Passt nicht auf die Maschine, egal wie es liegt: Teile es in Stücke, die zusammenpassen, oder mach es kleiner.",
  "split.reset": "Nähte, wo Promptline sie setzt",
  "split.note.plain":
    "{count:Naht|Nähte} {seams} {count:hat|haben} keinen Platz für eine Nase: Dort klebst du, am besten mit einem Streifen auf der Rückseite.",
  "split.note.gaps":
    "{count:Naht|Nähte} {seams} {count:läuft|laufen} durch eine Stelle, die für eine Nase zu schmal ist: Dort klebst du.",
  "split.note.numbers":
    "{name} behält seine Form, aber nicht seine Zahlen: Der Inspektor kann es nicht mehr daraus zeichnen.",
  "split.refused.number":
    "Das größte Stück und die Fuge sind Zahlen in mm, die Fuge höchstens {most}.",
  "split.refused.uncut":
    "{name} hat nichts zu schneiden: Nur ein Teil, das der Laser ausschneidet, lässt sich in Stücke teilen.",
  "split.refused.open":
    "Die Kontur von {name} ist nicht geschlossen und schneidet kein Teil aus: Schließe sie zuerst.",
  "split.refused.text":
    "Der Text {name} auf dem Teil hat keine Kontur, weil seine Schrift hier fehlt: Wähle zuerst eine andere Schrift.",
  "split.refused.locked": "{name} ist gesperrt: Entsperre es zuerst.",
  "split.refused.variants":
    "Die Zeichnung hat mehrere Varianten: Wähle zuerst eine davon.",
  "split.refused.sides":
    "{name} wird auf beiden Seiten graviert, und die Rückseite läge nicht mehr unter den Stücken: Teile es, bevor du die Rückseite zeichnest.",
  "split.refused.over":
    "{name} ragt über Platte {plate}, auf der andere Teile liegen, manche davon darunter: Schieb es dorthin, wo sonst nichts liegt, etwa unter die Platten, damit keines davon als Loch darin gilt.",
  "split.refused.machine":
    "Diese Maschine schneidet nichts ({machine}): Leg das Teil auf eine Platte einer Maschine, die schneidet.",
  "split.refused.thin":
    "Finger halten ab {least} mm Material: Nimm runde Nasen oder Schwalbenschwänze.",
  "split.refused.small":
    "Ein Stück misst mindestens {least} mm in jede Richtung.",
  "split.refused.fits":
    "{name} ist {width} × {height} mm groß und passt in ein Stück von {across} × {down} mm: Es gibt nichts zu teilen.",
  "split.refused.turn":
    "{name} passt in ein Stück, wenn du es um {angle}° drehst: Dreh es stattdessen.",
  "split.refused.narrow":
    "Es lässt sich nirgends so teilen, dass es hält: Der breiteste Streifen Material misst dort nur {width} mm.",
  "split.refused.range":
    "Naht {seam} muss zwischen {from} und {to} mm liegen, sonst wird ein Stück größer als das Bett.",
  "split.refused.pieces":
    "Es würden mehr als {most} Stücke: Mach das Teil kleiner oder ein Stück größer.",
  "split.refused.crossed":
    "Die Kontur kreuzt sich selbst, die Stücke ergäben das Teil nicht mehr: Vereinige zuerst seine Formen.",
  "split.refused.plates":
    "Die Stücke finden keine Platte: Die Zeichnung fasst höchstens {most} Platten.",
  "order.saved":
    "Gespeichert: {count} Dateien für xTool Studio. Der Ordner öffnet sich.",
  "order.savedOne":
    "Gespeichert: 1 Datei für xTool Studio. Der Ordner öffnet sich.",
  "order.folder": "Ordner für die xTool-Dateien wählen",
  "order.plateFile": "{name} – Platte {at} von {of}",
  "xtool.saveFirst":
    "Speichere das Projekt zuerst: Die Datei für xTool Studio kommt daneben",
  "solidcraft.saveFirst":
    "Speichere das Projekt zuerst: Das 3D-Modell kommt daneben",
  "order.toPlates": "Als Platten übernehmen",
  "order.toPlatesHint":
    "Legt die Kopien statt des Designs auf die Platten der Zeichnung, um Platte für Platte zu lasern; Rückgängig nimmt es zurück.",
  "order.noFont":
    "Die Schrift {font} des Designs lässt sich hier nicht lesen, darum können seine Texte die Wörter der Bestellungen nicht annehmen.",
  "order.notSaved":
    "Die Dateien des Auftrags konnten nicht gespeichert werden.",
  "series.rows": "Namen",
  "series.hint":
    "Der Entwurf einmal für jeden Namen einer Liste: der Name eingepasst, wo die Worte seines Textes stehen, die Kopien auf die Platten verschachtelt",
  "series.fields":
    "Ein Name pro Zeile, oder eine Tabelle, deren erste Zeile ihre Spalten nennt, etwa eine CSV. Jeder Name wird eine Kopie des Entwurfs.",
  "series.load": "CSV laden …",
  "series.namesInto": "Namen in",
  "series.column": "Spalte „{column}“",
  "series.noText": "– keiner –",
  "series.fit": "Einpassen",
  "series.fitBox": "In die Textbreite",
  "series.fitShape": "In „{shape}“",
  "series.fitNone": "Größe behalten",
  "series.width": "Breite",
  "series.widthHint":
    "Die Breite in mm, die ein Name höchstens einnimmt; leer die Breite des Textes im Entwurf",
  "series.nest": "Auf Platten verschachteln",
  "series.nestHint":
    "Die Kopien nach ihrer Form auf so viele Platten verschachtelt, wie sie brauchen; sonst in Reihen auf der Arbeitsfläche",
  "series.empty": "Namen einfügen, einer pro Zeile.",
  "series.planning": "Prüft die Namen …",
  "series.planFine":
    "{count} {count:Name, nicht stark verkleinert|Namen, keiner stark verkleinert}",
  "series.planCount": "{count} {count:Name|Namen}",
  "series.planShrunk": "{count} stark verkleinert",
  "series.planMissing": "{count} mit fehlenden Zeichen",
  "series.planUnfitted": "{count} {count:passt|passen} nicht in die Form",
  "series.lacks": "fehlt: {characters}",
  "series.noFit": "nicht in der Form",
  "series.more": "und {count} weitere",
  "series.failed": "Die Serie wurde nicht erstellt: {why}",
  "series.quoted": "„{words}“",
  "series.percent": "{percent} %",
  "series.tooMany": "Höchstens {max} Namen auf einmal",
  "series.chooseText": "Wähle den Text, der die Namen aufnimmt.",
  "series.noName": "Zeile {line} hat nichts in der Spalte „{column}“.",
  "series.badWidth": "Die Breite ist eine Zahl in mm über 0.",
  "series.left":
    "{count} passten nicht auf die Arbeitsfläche: Vergrößere sie oder mach weniger auf einmal.",
  "series.onPieces": "Auf erkannte Werkstücke ({count})",
  "series.onPiecesHint":
    "Jede Zeile auf ein eigenes Werkstück, das die Kamera des X1 erkannt hat: mittig, mitgedreht, kleiner, wo nötig",
  "series.noPieces":
    "Ein Foto des Betts, das das Material erkennt, zeigt die Werkstücke für die Zeilen",
  "series.unplaced": "Für {names} blieb kein Werkstück",
  "menu.importPicture": "Bild importieren …",
  "phone.menu": "Handy …",
  "menu.chatFind": "Im Chat suchen",
  "menu.dictate": "Nachricht diktieren",
  "menu.chatMedia": "Bilder und PDFs des Chats",
  "phone.title": "Handy",
  "phone.button": "Handy",
  "phone.on": "Handys im Heimnetz dürfen Promptline erreichen",
  "phone.problem": "Das Handy erreicht Promptline nicht: {problem}",
  "phone.offHint":
    "Schalte es ein und scanne den QR-Code mit der Kamera deines Handys. Dein Handy zeigt dann Chat und Zeichenfläche im Browser, und du schreibst dem Agenten vom Sofa aus.",
  "phone.noNetwork":
    "Dieser Computer ist in keinem Heimnetz. Verbinde ihn mit deinem WLAN.",
  "phone.paused":
    "Fünfmal wurde ein falscher Code eingegeben, deshalb koppelt der letzte Code kein Handy mehr. Gleich kommt ein neuer.",
  "phone.others": "Weitere Adressen dieses Computers: {list}",
  "phone.scan":
    "Scanne den Code mit der Kamera deines Handys, im selben WLAN wie dieser Computer. Er koppelt ein Handy und gilt {minutes} Min.",
  "phone.connected": "Handys mit geöffneter Seite: {count}",
  "phone.since": "seit {date}",
  "phone.lastUsed": "zuletzt {date}",
  "phone.openNow": "Seite gerade offen",
  "phone.removeNamed": "{name} entfernen",
  "phone.remove": "Entfernen",
  "phone.none": "Noch ist kein Handy gekoppelt.",
  "phone.phones": "Gekoppelte Handys",
  "phone.note":
    "Nur Handys in deinem Heimnetz, die den Code gescannt haben, erreichen Promptline. Beim ersten Mal fragt Windows vielleicht, ob Promptline das Netzwerk nutzen darf: Erlaube es für private Netzwerke.",
  "phone.done": "Fertig",
  "phone.chat": "Chat",
  "phone.canvas": "Zeichenfläche",
  "phone.photo": "Fotos hinzufügen",
  "phone.send": "Senden",
  "phone.stop": "Stoppen",
  "phone.undo": "Rückgängig",
  "phone.redo": "Wiederholen",
  "phone.fit": "Arbeitsfläche einpassen",
  "phone.prompt": "Nachricht an den Agenten",
  "phone.pairHint":
    "Dieses Handy ist nicht gekoppelt. Wähle in Promptline auf deinem Computer im Menü „Handy …“ und scanne den QR-Code oder tippe seine sechs Ziffern hier ein.",
  "phone.dropPhoto": "{name} entfernen",
  "phone.photoComing": "Ein Foto wird vorbereitet",
  "phone.filesFull":
    "Eine Nachricht fasst höchstens {count} Fotos und Skizzen. Nimm zuerst eines weg.",
  "phone.filesLeft":
    "Weggelassen: {left}. Eine Nachricht fasst höchstens {count} Fotos und Skizzen.",
  "phone.filesUnread": "Fotos, die dieser Browser nicht lesen kann: {count}",
  "phone.typeCode": "Oder tippe diesen Code auf dem Handy ein:",
  "phone.codeLabel": "Der Code vom Computer",
  "phone.pairButton": "Koppeln",
  "phone.pairWrong":
    "Dieser Code stimmt nicht oder ist abgelaufen. Das Fenster auf dem Computer zeigt den aktuellen.",
  "phone.installIos":
    "Tipp: Mit Teilen → Zum Home-Bildschirm liegt Promptline Lite als App auf deinem Home-Bildschirm. Dort tippst du einmal den Code vom Computer ein.",
  "phone.installAndroid":
    "Tipp: Mit ⋮ → Zum Startbildschirm hinzufügen liegt Promptline Lite auf deinem Startbildschirm.",
  "phone.installClose": "Tipp schließen",
  "phone.away":
    "Promptline auf dem Computer ist nicht erreichbar. Sobald es dort wieder läuft, verbindet sich diese Seite von selbst.",
  "phone.awayRetry": "Erneut versuchen",
  "phone.failed":
    "Nicht erledigt: Promptline auf dem Computer ist nicht erreichbar.",
  "phone.linkOn": "Mit Promptline verbunden",
  "phone.linkConnecting": "Verbindung mit Promptline …",
  "phone.linkOff": "Nicht mit Promptline verbunden",
  "phone.sending": "Wird gesendet …",
  "phone.older": "Ältere Nachrichten laden",
  "phone.chooseFailed":
    "Das Bild ließ sich nicht wählen. Versuch es im Fenster.",
  "phone.notSentAway":
    "Nicht gesendet: Promptline auf dem Computer ist nicht erreichbar. Deine Nachricht steht noch hier. Tippe noch einmal auf Senden, sobald Promptline wieder da ist.",
  "phone.notSentLarge":
    "Nicht gesendet: Die Fotos sind zusammen zu groß. Nimm eines weg und sende noch einmal.",
  "phone.notSentNoWindow":
    "Nicht gesendet: Das Fenster von Promptline ist auf dem Computer nicht offen. Deine Nachricht steht noch hier. Tippe noch einmal auf Senden, sobald das Fenster offen ist.",
  "phone.notSentRefused":
    "Nicht gesendet: Promptline hat die Nachricht nicht angenommen.",
  "phone.replies": "Antworten zum Senden",
  "phone.noteDone": "Promptline ist fertig",
  "phone.noteAsks": "Promptline fragt dich",
  "phone.noteFailed": "Promptline kam nicht weiter",
  "phone.noteDoneMessage": "Der Agent hat seinen Zug beendet.",
  "phone.noteTestTitle": "Promptline",
  "phone.noteTest": "So sagt dir Promptline, dass der Agent fertig ist.",
  "phone.sound": "Ton und Vibration, wenn der Agent fertig ist",
  "phone.ask": "Dazu schreiben ({count})",
  "phone.askHint":
    "Zum Chat, um zu schreiben, was mit den angetippten Objekten passieren soll",
  "phone.notifyTitle": "Push über Home Assistant",
  "phone.notifyHint":
    "Ist der Agent fertig oder fragt er, während kein Fenster und keine Handy-Seite vorne ist, meldet es die Home-Assistant-App auf deinem Handy, und ein Tipp öffnet die Seite. Ein langlebiges Token erstellst du in Home Assistant unter Profil, Sicherheit; der Dienst ist der Benachrichtigungsdienst deines Handys.",
  "phone.notifyUrl": "Adresse",
  "phone.notifyService": "Benachrichtigungsdienst",
  "phone.notifyToken": "Token",
  "phone.notifyTokenSaved": "Im Schlüsselbund gespeichert",
  "phone.notifySave": "Speichern",
  "phone.notifyTest": "Testen",
  "phone.notifyRemove": "Entfernen",
  "phone.notifySaved": "Gespeichert.",
  "phone.notifySent": "Gesendet: schau aufs Handy.",
  "phone.notifyFailed": "Home Assistant hat ihn nicht angenommen: {message}",
  "phone.notifyAddress":
    "Braucht eine Adresse wie http://homeassistant.local:8123 und einen Dienst wie mobile_app_pixel_8.",
  "phone.notifyMissing": "Speichere zuerst Adresse, Dienst und Token.",
  "phone.bedPhoto": "Foto des Betts vom X1",
  "phone.bedPhotoTaking": "Der X1 macht ein Foto des Betts …",
  "phone.bedPhotoTaken": "Das Foto des Betts liegt unter der Zeichnung.",
  "phone.bedPhotoFailed": "Kein Foto des Betts: {message}",
  "phone.look": "Wie gelasert, im Material",
  "phone.lookFailed":
    "Das Bild wie gelasert kam nicht. Du siehst die Zeichnung.",
  "phone.project": "Projekt",
  "phone.tabRefused":
    "Gerade nicht: Ein Agent oder ein Gerät arbeitet, oder der Tab wurde geschlossen.",
  "phone.library": "Rezepte und Vorlagen",
  "phone.recipes": "Rezepte",
  "phone.templates": "Vorlagen",
  "phone.run": "Ausführen",
  "phone.back": "Zurück",
  "phone.close": "Schließen",
  "phone.runGone": "Dieses Rezept oder diese Vorlage gibt es nicht mehr.",
  "phone.templatePlaced": "{name} liegt auf der Zeichenfläche.",
  "add.shapes": "Formen",
  "add.paper": "Karten & Papier",
  "add.hint.polygon":
    "Eine gleichmäßige Form mit beliebig vielen Ecken; der Inspektor ändert sie.",
  "add.hint.star":
    "Ein Stern, dessen Zacken und Innenradius der Inspektor ändert.",
  "add.hint.qr-code":
    "Ein QR-Code für Text, Webadresse, WLAN oder Kontakt, zum Gravieren.",
  "add.hint.barcode":
    "Ein Barcode, Code 128 oder EAN-13, oder ein DataMatrix, zum Gravieren.",
  "add.hint.finger-box":
    "Die Seiten einer Box, die ineinander stecken, für die Dicke deines Materials.",
  "add.hint.mechanism":
    "Ein Scharnier für einen Deckel, ein Schieberiegel oder ein Zahlenschloss mit seinem Code, das sich in deinem Material bewegt.",
  "add.hint.hinge":
    "Reihen von Schlitzen, mit denen sich eine feste Platte wie Sperrholz biegen lässt.",
  "add.hint.puzzle":
    "Ein Puzzle zum Schneiden, über eine Fläche oder das gewählte Bild: Teile, Nasen und Rahmen einstellbar.",
  "add.hint.gear":
    "Ein Zahnrad mit echten Zähnen; Zähnezahl und Größe stellst du ein.",
  "add.hint.dovetail":
    "Zwei Bretter, die mit Schwalbenschwänzen ineinandergreifen.",
  "add.hint.tslot":
    "Der Schlitz für eine Schraube und ihre Mutter, zum Schneiden in die Kante eines Bretts.",
  "add.hint.tag": "Ein Anhänger mit runden Ecken und einem Loch zum Aufhängen.",
  "add.hint.coaster": "Ein runder Untersetzer mit gewelltem oder glattem Rand.",
  "add.hint.cake-topper":
    "Ein Name auf einem oder zwei Stäben, die Buchstaben zu einem Teil verbunden, zum Schneiden.",
  "add.hint.slot":
    "Ein Langloch mit runden Enden, für eine Schraube, die gleitet, oder einen Riemen.",
  "add.hint.folding-box":
    "Eine Schachtel aus Karton mit Steckverschluss an beiden Enden, ihre Falze gerillt",
  "add.hint.card": "Eine einmal gefaltete Karte, ihr Falz gerillt",
  "add.hint.envelope": "Ein Umschlag für eine Karte einer Größe",
  "add.hint.test-grid":
    "Felder mit verschiedener Leistung und Geschwindigkeit: einmal gelasert, zeigen sie die besten Werte für ein Material.",
  "add.hint.kerf-test":
    "Ein Kamm mit Schlitzen und eine Lasche zum Schneiden: Der Schlitz, der die Lasche fest hält, zeigt die Fuge des Materials.",
  "add.hint.registration":
    "Punkte in den Ecken, die die Kamera findet, um den Schnitt genau auf einen Druck zu legen, für Sticker.",
  "add.hint.align-marks":
    "Drei Marken, die der O1 neben ein Motiv druckt und die der X1 oder der C1 findet, um seine Linien auf dem Druck zu schneiden.",
  "add.hint.import":
    "Ein Foto, eine Zeichnung oder ein xTool-Studio-Projekt von deinem Computer, zum Gravieren, Schneiden oder Nachzeichnen.",
  "add.hint.icon":
    "Ein freies Icon, etwa ein Herz oder ein Baum, nach Namen gesucht, zum Schneiden oder Gravieren.",
  "icons.title": "Icons",
  "icons.search": "Icons suchen",
  "icons.placeholder": "Herz, Baum, Stern …",
  "icons.size": "Größe",
  "icons.layer": "Ebene",
  "icons.loading": "Die Icons werden geladen …",
  "icons.failed": "Die Icons konnten nicht geladen werden.",
  "icons.none": "Kein Icon passt zu „{query}“.",
  "icons.credit": "Icons von Lucide, ISC-Lizenz",
  "icons.refusedSize":
    "Die Größe braucht eine Zahl über 0 mm, höchstens {max} mm.",
  "icons.locked": "Jede Ebene ist gesperrt; entsperre zuerst eine.",
  "add.hint.template":
    "Deine eigenen Entwürfe, etwa ein Türschild, mit ihren Feldern gesichert und mit neuen Worten wieder eingefügt.",
  "templates.title": "Meine Vorlagen",
  "templates.name": "Name der Vorlage",
  "templates.saveSelection": "Auswahl sichern",
  "templates.saveAll": "Zeichnung sichern",
  "templates.empty":
    "Noch keine Vorlagen. Wähle einen Entwurf aus, gib ihm einen Namen und sichere ihn hier.",
  "templates.insert": "Einfügen",
  "templates.rename": "„{name}“ umbenennen",
  "templates.delete": "„{name}“ löschen",
  "templates.fields": "„{name}“ mit",
  "templates.noFields": "„{name}“ hat keine Felder; sie kommt, wie sie ist.",
  "templates.nameFirst": "Gib der Vorlage zuerst einen Namen.",
  "templates.drawn":
    "Ein anderer Name wird als Bild im Stil des Motivs gezeichnet und zum Umriss gemacht; das dauert ein paar Minuten und kostet ein Bild deines Kontingents.",
  "lettering.title": "Name im Motiv",
  "lettering.hint":
    "Zieh einen Rahmen um den Namen, mit Platz darüber und darunter für hohe Buchstaben. Ein anderer Name wird im selben Stil als Bild gezeichnet und zum Umriss gemacht, es braucht also keine Schrift; alles außerhalb des Rahmens bleibt, wie es ist.",
  "lettering.paper":
    "Das Motiv mit dem Rahmen um seinen Namen; ziehen zeichnet ihn, die Pfeiltasten verschieben ihn, mit Umschalt ändern sie seine Größe",
  "lettering.now": "Steht jetzt da",
  "lettering.nowHint": "So wie er im Motiv geschrieben ist",
  "lettering.new": "Neuer Name",
  "lettering.newHint": "Leer: den Namen nur markieren",
  "lettering.template": "Als Vorlage sichern",
  "lettering.templateHint": "Ihr Name, etwa Familienschild",
  "lettering.keep": "Sichern",
  "lettering.draw": "Neuen Namen zeichnen",
  "lettering.remove": "Markierung entfernen",
  "lettering.change": "Namen ändern …",
  "lettering.none":
    "Wähle zuerst das Motiv mit dem Namen aus, als einen einzigen Pfad.",
  "lettering.textFirst": "Sag zuerst, welcher Name jetzt da steht.",
  "lettering.saved":
    "„{name}“ liegt in Meine Vorlagen und fragt ab jetzt nach dem Namen.",
  // Eine Liste von Namen, jeder vom Bildmodell ins Motiv gezeichnet.
  "names.title": "Namen aus einer Liste",
  "names.design": "Für das Motiv mit dem Namen „{name}“.",
  "names.template": "Für die Vorlage „{template}“ mit dem Namen „{name}“.",
  "names.hint":
    "Ein Name pro Zeile oder eine Tabelle, deren Spalte Anzahl sagt, wie viele. Das Bildmodell zeichnet jeden Namen einmal, im Stil des Motivs.",
  "names.fields": "Weitere Spalten füllen die Texte des Motivs: {fields}.",
  "names.drafts": "Entwürfe je Name",
  "names.draftsHint":
    "Der beste wird genommen, du kannst auch einen anderen nehmen; mit einem Entwurf sind es halb so viele Bilder.",
  "names.empty": "Gib die Namen ein oder lade eine CSV.",
  "names.pieces": "{pieces} Stück, {names} {names:Name|verschiedene Namen}.",
  "names.planPlan":
    "{count} {count:Name ist|Namen sind} neu: {pictures} {pictures:Bild|Bilder} deines ChatGPT-Kontingents, etwa {time}.",
  "names.planCost":
    "{count} {count:Name ist|Namen sind} neu: {pictures} {pictures:Bild|Bilder} für etwa {cost}, etwa {time}.",
  "names.planKey":
    "{count} {count:Name ist|Namen sind} neu: {pictures} {pictures:Bild|Bilder} über deinen Schlüssel, für die der Anbieter vorher keinen Preis nennt, etwa {time}.",
  "names.planKnown":
    "{count} {count:ist|sind} schon gezeichnet und {count:kostet|kosten} nichts.",
  "names.planNone": "Alle Namen sind gezeichnet, es fällt nichts mehr an.",
  "names.seconds": "{count} Sekunden",
  "names.minutes": "{count} {count:Minute|Minuten}",
  "names.skippedEmpty":
    "{count:Zeile|Zeilen} {rows} {count:hat|haben} keinen Namen und {count:bleibt|bleiben} weg.",
  "names.skippedLong":
    "{count:Zeile|Zeilen} {rows} {count:ist|sind} länger als {max} Zeichen und {count:bleibt|bleiben} weg.",
  "names.draw": "{count} Namen zeichnen",
  "names.goOn": "Mit {count} Namen weitermachen",
  "names.stop": "Anhalten",
  "names.running": "Name {at} von {of}: „{name}“ …",
  "names.starting": "Der erste Name ist unterwegs …",
  "names.meanwhile":
    "Du kannst das hier schließen und weiterarbeiten; der Chat sagt, wenn sie da sind.",
  "names.stopped": "Angehalten: {why}",
  "names.resets": "Es beginnt neu: {time}.",
  "names.check":
    "Lies jeden Namen Buchstabe für Buchstabe: Das Bildmodell kann sich verschreiben.",
  "names.list": "Die Namen im Motiv",
  "names.state.new": "noch nicht gezeichnet",
  "names.state.waiting": "wartet",
  "names.state.drawing": "wird gezeichnet …",
  "names.state.done": "fertig",
  "names.state.look": "{count} Teile, bitte ansehen",
  "names.state.lookHint":
    "Das Motiv zerfällt in mehr Teile als vorher: Ein Teil des Namens hat keinen Halt.",
  "names.state.failed": "nicht geklappt",
  "names.state.out": "ausgelassen",
  "names.state.own": "steht schon im Motiv",
  "names.again": "Neu zeichnen",
  "names.next": "Anderer Entwurf",
  "names.larger": "Größer zeigen",
  "names.quantity": "Anzahl",
  "names.draft": "Entwurf {at}/{of}",
  "names.out": "Auslassen",
  "names.in": "Aufnehmen",
  "names.act": "{act}: {name}",
  "names.missing":
    "{count} {count:Name ist|Namen sind} noch nicht gezeichnet und {count:fehlt|fehlen} dann.",
  "names.lay": "{count} Stück auf Platten legen",
  "names.layNone": "Auf Platten legen",
  "names.laid": "{count} Stück mit Namen auf {plates} {plates:Platte|Platten}.",
  "names.left":
    "{count} passen auf keine Platte: Vergrößere die Arbeitsfläche oder verkleinere das Motiv.",
  "names.none": "Markiere zuerst, wo der Name im Motiv steht: Name im Motiv …",
  "names.several":
    "Das Motiv hat mehrere markierte Namen, eine Liste gibt aber jedem Stück nur einen.",
  "names.chatDrawn":
    "{count} {count:Name ist|Namen sind} ins Motiv gezeichnet.",
  "names.chatNext":
    "Lies {count:ihn|sie} in „Namen aus einer Liste …“ Buchstabe für Buchstabe und leg {count:ihn|sie} dort auf die Platten.",
  "names.chatLoose":
    "Mit {names} zerfällt das Motiv in mehr Teile: Nimm einen anderen Entwurf oder lass neu zeichnen.",
  "names.chatFailed": "Nicht geklappt hat es bei {names}.",
  "names.chatStopped": "Die Liste hat angehalten: {why}",
  "names.chatCancelled": "Die Liste wurde angehalten.",
  "names.chatLeft":
    "{count} {count:Name fehlt|Namen fehlen} noch; ein Klick in „Namen aus einer Liste …“ macht weiter.",
  "names.chatLocal":
    "Das läuft ohne den Agenten des Chats, ein Name nach dem anderen. „Namen aus einer Liste …“ zeigt jeden, sobald er da ist: Lies sie dort durch und leg sie dann auf die Platten.",
  "names.chatThere":
    "Alle {count} Namen sind schon gezeichnet und kosten nichts. Lies sie in „Namen aus einer Liste …“ durch und leg sie dort auf die Platten.",
  "variants.title": "Varianten",
  "variants.take": "Variante {name} nehmen",
  "variants.hint":
    "Behält diese Variante auf der Arbeitsfläche; die anderen verschwinden.",
  "plates.title": "Platten",
  "plates.plate": "Platte {at}",
  "plates.named": "Platte {at} · {name}",
  "plates.front": "Vorderseite",
  "plates.back": "Rückseite",
  "plates.rename": "Name von Platte {at}",
  "plates.tag":
    "Macht Platte {at} zur aktiven Platte, die xTool Studio öffnet. Ein Doppelklick benennt sie.",
  "plates.namePlaceholder": "Platte {at}: ein Name, etwa Eiche",
  "plates.summary": "{count} {count:Teil|Teile} · {time}",
  "plates.parts": "{count} {count:Teil|Teile}",
  "plates.empty": "leer",
  "plates.show":
    "Zeigt Platte {at}, die xTool Studio öffnet: {what}. Ein Doppelklick benennt sie.",
  "plates.add": "Eine Platte hinter der letzten hinzufügen",
  "plates.addShort": "Platte",
  "plates.earlier": "Frühere Platten",
  "plates.later": "Spätere Platten",
  "plates.remove": "Die leere Platte {at} entfernen",
  "plates.of": "Platte {at} von {of}",
  "plates.next": "Nächste Platte",
  "plates.bedUnder": "Das Foto des Betts liegt unter Platte {at}.",
  "plates.bedHere": "Unter Platte {at} legen",
  "plates.openOne": "Platte {at} in xTool Studio öffnen",
  "plates.nested": "Auf {plates} Platten verschachtelt.",
  "plates.nestedOne": "Auf eine Platte verschachtelt.",
  "templates.taken": "Eine Vorlage „{name}“ gibt es schon.",
  "templates.deleteDetail":
    "Die Vorlage wird endgültig gelöscht. Zeichnungen, in denen sie steckt, bleiben, wie sie sind.",
  "templates.replaceAsk": "Vorlage „{name}“ ersetzen?",
  "templates.replaceDetail":
    "Eine Vorlage mit diesem Namen gibt es schon; ihr bisheriger Inhalt geht endgültig verloren.",
  "templates.replace": "Ersetzen",
  "grid.title": "Materialtest",
  "grid.hint":
    "Ein Feld für jede Leistung und Geschwindigkeit, jedes auf einer eigenen Ebene mit seinen Werten. Lasere es einmal in xTool Studio auf einem Rest des Materials, klicke dann auf das schönste Feld und wähle „Als Preset speichern …“.",
  "grid.process": "Prozess",
  "grid.power": "Leistung",
  "grid.powerHint": "Von der niedrigsten bis zur höchsten Leistung, in Prozent",
  "grid.powerSteps": "Zeilen der Leistung",
  "grid.speed": "Geschwindigkeit",
  "grid.speedHint":
    "Von der langsamsten bis zur schnellsten Geschwindigkeit, in mm/s",
  "grid.speedSteps": "Spalten der Geschwindigkeit",
  "grid.passes": "Durchgänge",
  "grid.cell": "Größe eines Felds",
  "grid.gap": "Abstand dazwischen",
  "grid.label": "Titel (optional)",
  "grid.labelHint": "z. B. Birke Sperrholz 3 mm",
  "grid.axisPower": "Leistung (%)",
  "grid.axisSpeed": "Geschwindigkeit (mm/s)",
  "grid.make": "Test hinzufügen",
  "grid.summary": "{count} Felder, etwa {width} × {height} mm",
  "grid.refusedPower": "Die Leistung ist 1 bis 100 %.",
  "grid.refusedSpeed": "Die Geschwindigkeit ist 0,1 bis 1000 mm/s.",
  "grid.refusedSteps": "Zeilen und Spalten sind 1 bis {most}.",
  "grid.refusedPasses": "Die Durchgänge sind 1 bis 50.",
  "grid.refusedCell":
    "Ein Feld ist 2 bis 100 mm groß, der Abstand 0 bis 50 mm.",
  "grid.material": "Material",
  "grid.noMaterial": "Kein Material",
  "kerf.title": "Fugentest",
  "kerf.hint":
    "Ein Kamm mit Schlitzen und eine Lasche, ohne Fugenausgleich geschnitten. Jeder Schlitz ist um das Doppelte der Fuge, die seine Zahl nennt, schmaler als die Lasche. Schneide ihn in xTool Studio und stecke die Lasche in die Schlitze: Der engste, in den sie noch fest passt, nennt die Fuge.",
  "kerf.module": "Lasermodul",
  "kerf.moduleHint":
    "Das Modul des X1, das den Test schneidet: Jedes brennt eine andere Breite weg, deshalb wird die Fuge nur für dieses gespeichert",
  "kerf.noValues":
    "Promptline kennt für dieses Material keine Leistung und kein Tempo auf diesem Modul: Stelle sie vor dem Schneiden an der Ebene „Kerf test“ ein; ein Testraster zum Schneiden zeigt sie",
  "kerf.range": "Fuge",
  "kerf.rangeHint": "Vom weitesten bis zum engsten Schlitz, in mm",
  "kerf.step": "Schritt",
  "kerf.tab": "Breite der Lasche",
  "kerf.depth": "Tiefe der Schlitze",
  "kerf.unit": "Fuge (mm)",
  "kerf.summary": "{count} Schlitze, etwa {width} × {height} mm",
  "kerf.refusedRange":
    "Die Fuge reicht von 0 bis 2 mm, der Schritt über 0, höchstens {most} Schlitze.",
  "kerf.refusedTab":
    "Die Lasche ist breiter als die doppelte größte Fuge und 1 mm, höchstens 50 mm; die Schlitze sind 3 bis 50 mm tief.",
  "test.grid": "Materialtest",
  "test.kerf": "Fugentest",
  "test.gridHint":
    "Nach dem Lasern auf das schönste Feld klicken, dann „Als Preset speichern …“.",
  "test.cell": "{power} %, {speed} mm/s, {passes}×",
  "test.cellPicked":
    "Feld {power} %, {speed} mm/s, {passes}×. „Als Preset speichern …“ behält seine Werte für {material}.",
  "test.kerfHint":
    "Stecke die Lasche in die Schlitze: Der engste, in den sie noch fest passt, nennt die Fuge. Klicke seine Zahl, um sie für {material}, geschnitten mit {module}, zu speichern.",
  "test.kerfNow": "Die Fuge ist jetzt {kerf}.",
  "test.kerfKeep": "{kerf} als Fuge von {material} mit {module} speichern",
  "test.kerfKept": "Die Fuge von {material} mit {module} ist jetzt {kerf}.",
  "test.applyKerfLayers": "Auf den Entwurf anwenden",
  "test.applyKerfOne": "Auf den Entwurf anwenden: 1 Teil",
  "test.applyKerf": "Auf den Entwurf anwenden: {count} {count:Teil|Teile}",
  "kerfApply.title": "{kerf} auf den Entwurf anwenden?",
  "kerfApply.group": "{name} {from} → {to}",
  "kerfApply.layer": "die Ebene {name} {from} → {to}",
  "kerfApply.parameter": "der Parameter {name} {from} → {to}",
  "kerfApply.detail": "Jedes nimmt sie dort, wo es liegt: {changes}.",
  "kerfApply.changed":
    "{name} bleibt, wie es ist: Seine Teile wurden von Hand geändert.",
  "kerfApply.refused":
    "{name} bleibt, wie es ist: Seine Maße nehmen diese Fuge nicht.",
  "kerfApply.inlay":
    "{name} behält die Fuge, mit der es entstand: Mache die Einlegearbeit neu, wenn das Teil passen muss.",
  "kerfApply.piece":
    "{name} wurde mit einer anderen Fuge geteilt und behält sie: Mach die Teilung rückgängig und teile es neu, wenn die Stücke passen müssen.",
  "kerfApply.undo": "Rückgängig nimmt es zurück.",
  "kerfApply.done": "Der Entwurf hat jetzt die Fuge von {kerf}.",
  "kerfApply.none": "Nichts auf die Fuge zu bringen",
  "kerfApply.noneDetail":
    "Sobald die Fuge des Materials der Zeichnung gemessen ist, mit dem passenden Schlitz eines Fugentests oder unter „Materialien …“ eingetippt, nehmen die Boxen, Scharniere, Riegel und Schlösser mit eigener Fuge und die Ebenen zum Schneiden mit Fuge sie hier. Nichts an diesem Entwurf wartet gerade auf eine gemessene Fuge.",
  "test.missing":
    "{material} ist nicht in der Materialbibliothek dieses Computers.",
  "test.chooseMaterial":
    "Wähle zuerst das Material der Zeichnung, um zu speichern, was der Test zeigt.",
  "code.title": "QR-Code oder Barcode",
  "code.type": "Art",
  "code.type.qr": "QR-Code",
  "code.type.datamatrix": "DataMatrix",
  "code.type.code128": "Code 128",
  "code.type.ean13": "EAN-13",
  "code.kind": "Inhalt",
  "code.kind.text": "Text oder Adresse",
  "code.kind.wifi": "WLAN",
  "code.kind.contact": "Kontakt",
  "code.text": "Text oder Adresse",
  "code.text.code128": "Text",
  "code.text.ean13": "Ziffern",
  "code.placeholder.ean13": "12 oder 13 Ziffern",
  "code.ssid": "Netzwerk",
  "code.password": "Passwort",
  "code.security": "Sicherheit",
  "code.security.WPA": "WPA, WPA2, WPA3",
  "code.security.WEP": "WEP",
  "code.security.nopass": "Keine",
  "code.hidden": "Verborgenes Netzwerk",
  "code.name": "Name",
  "code.organization": "Firma",
  "code.phone": "Telefon",
  "code.email": "E-Mail",
  "code.url": "Webseite",
  "code.address": "Adresse",
  "code.size": "Größe",
  "code.width": "Breite",
  "code.height": "Höhe der Striche",
  "code.correction": "Fehlerkorrektur",
  "code.level": "{percent} % dürfen fehlen",
  "code.quiet": "Ruhezone",
  "code.modules": "Module",
  "code.label": "Text unter den Strichen",
  "code.invert": "Invertiert",
  "code.invertHint":
    "Invertiert graviert die hellen Module und die Ruhezone, für Schiefer oder eloxiertes Aluminium, die der Laser heller macht.",
  "code.make": "Hinzufügen",
  "code.apply": "Übernehmen",
  "code.edit": "Code bearbeiten …",
  "code.empty": "Der Code braucht einen Text.",
  "code.emptySsid": "Ein WLAN-Code braucht den Namen des Netzwerks.",
  "code.emptyName": "Ein Kontakt braucht einen Namen.",
  "code.refusedSize": "Die Größe ist über 0 und höchstens {most} mm.",
  "code.refusedQuiet": "Die Ruhezone hat 0 bis {most} Module.",
  "code.refused": "Diese Werte ergeben keinen Code.",
  "code.refused.tooLong": "Der Text ist zu lang für diesen Code.",
  "code.refused.ascii":
    "Code 128 nimmt Buchstaben ohne Umlaute und Akzente, Ziffern, Leerzeichen und Zeichen wie - oder /.",
  "code.refused.latin1": "Ein DataMatrix-Code nimmt kein € und keine Emoji.",
  "code.refused.digits":
    "Ein EAN-13 hat 12 Ziffern, oder 13 mit seiner Prüfziffer.",
  "code.refused.check": "Die Prüfziffer dieses EAN-13 ist {check}.",
  "code.refused.font": "Die Schrift lädt noch.",
  "code.name.qr": "QR-Code",
  "code.name.datamatrix": "DataMatrix",
  "code.name.code128": "Barcode",
  "code.name.ean13": "EAN-13",
  "stamp.title": "Stempel",
  "stamp.margin": "Rand",
  "stamp.handle": "Kerbe für oben",
  "stamp.hint":
    "Die Auswahl wird gespiegelt, damit der Stempel sie richtig herum druckt; alles um sie herum im Rahmen wird weggraviert, und der Rahmen wird ausgeschnitten. Die Kerbe zeigt, wie herum der Stempel auf den Griff kommt. Die Zeichnung bekommt das gewählte Material.",
  "stamp.make": "Stempel erstellen",
  "stamp.refused": "Der Rand ist über 0 und höchstens {most} mm.",
  "stamp.nothing":
    "Die Auswahl hat nichts, was ein Stempel erhaben macht: eine Form mit Füllung oder Kontur oder einen Text.",
  "stamp.name.group": "Stempel",
  "stamp.name.engraving": "Stempelgravur",
  "stamp.name.outline": "Stempelumriss",
  "menu.polygon": "Vieleck",
  "menu.star": "Stern",
  "menu.hinge": "Biegescharnier",
  "menu.puzzle": "Puzzle",
  "menu.gear": "Zahnrad",
  "menu.kerfTest": "Fugentest …",
  "menu.applyKerf": "Fuge des Materials auf den Entwurf anwenden",
  "menu.savePreset": "Als Preset speichern …",
  "menu.dovetail": "Schwalbenschwanz-Verbindung",
  "menu.tslot": "T-Nut für Schraube",
  "menu.tag": "Anhänger",
  "menu.coaster": "Untersetzer",
  "menu.slot": "Langloch",
  "box.title": "Box mit Fingerzinken",
  "box.width": "Breite",
  "box.depth": "Tiefe",
  "box.height": "Höhe",
  "box.thickness": "Materialstärke",
  "box.finger": "Breite eines Zinkens",
  "box.fingerAuto": "3 × die Stärke",
  "box.kerf": "Schnittfuge des Lasers",
  "box.outer": "Außenmaße",
  "box.lid": "Mit Deckel",
  "box.hinged": "Deckel zum Klappen, ohne Zinken",
  "box.make": "Erstellen",
  "folding.box": "Faltschachtel",
  "folding.card": "Grußkarte",
  "folding.envelope": "Briefumschlag",
  "folding.length": "Länge",
  "folding.width": "Breite",
  "folding.height": "Höhe",
  "folding.thickness": "Karton",
  "folding.glue": "Klebelasche",
  "folding.fold": "Falz",
  "folding.side": "Seitlich",
  "folding.top": "Oben",
  "folding.cardWidth": "Kartenbreite",
  "folding.cardHeight": "Kartenhöhe",
  "folding.hint.box":
    "Die Innenmaße. Die Kontur wird geschnitten, die Falze gerillt: auf dem C1 gedrückt, auf dem X1 leicht graviert.",
  "folding.hint.card":
    "Die Größe gefaltet. Die Kontur wird geschnitten, der Falz gerillt: auf dem C1 gedrückt, auf dem X1 leicht graviert.",
  "folding.hint.envelope":
    "Die Größe der Karte, die rundum 3 mm Luft bekommt. Die Kontur wird geschnitten, die Falze gerillt.",
  "folding.make": "Hinzufügen",
  "folding.refused": "{field} ist eine Zahl in mm über 0 und höchstens {most}.",
  "folding.refusedBox":
    "Der Karton ist dünner als ein Viertel von Länge und Breite, die Klebelasche höchstens so breit wie die Breite.",
  "folding.outline": "Kontur",
  "folding.folds": "Falze",
  "folding.scoreLayer": "Ritzen",
  "folding.sideHint":
    "Die Karte ist an ihrer linken Seite gefaltet, wie ein Buch",
  "folding.topHint": "Die Karte ist oben gefaltet",
  "box.refused": "{field} nimmt eine Zahl in mm, mehr als 0.",
  "box.narrow":
    "Ein Zinken ist mindestens so breit, wie das Material dick ist: {least} mm.",
  "mechanism.title": "Scharnier, Riegel oder Schloss",
  "mechanism.kind": "Art",
  "mechanism.pin-hinge": "Stiftscharnier für einen Deckel",
  "mechanism.latch": "Schieberiegel",
  "mechanism.number-lock": "Zahlenschloss",
  "mechanism.thickness": "Materialstärke",
  "mechanism.clearance": "Spiel beweglicher Teile",
  "mechanism.kerf": "Schnittfuge des Lasers",
  "mechanism.kerfAuto": "Wie die Ebene",
  "mechanism.knuckles": "Scharnierglieder",
  "mechanism.radius": "Radius eines Glieds",
  "mechanism.radiusAuto": "Das Mindeste, das hält",
  "mechanism.pin": "Gekaufter runder Stift",
  "mechanism.pinAuto": "Vierkantstift aus der Platte",
  "mechanism.opening": "Öffnet um",
  "mechanism.width": "Breite des Riegels",
  "mechanism.length": "Länge des Riegels",
  "mechanism.travel": "Weg in die Falle",
  "mechanism.code": "Code",
  "mechanism.diameter": "Durchmesser einer Scheibe",
  "mechanism.hint.pin-hinge":
    "Glieder abwechselnd auf dem Deckel und hinten an der Box, und ein Stift durch sie. Die 3D-Ansicht dreht den Deckel darauf.",
  "mechanism.hint.latch":
    "Ein Riegel in einer Führung vorn an der Box, der nach oben in eine Falle am Deckel gleitet, mit Knauf und Griff zum Schieben.",
  "mechanism.hint.number-lock":
    "Eine Scheibe mit den Ziffern 0 bis 9 für jede Ziffer des Codes, auf einer Vierkantachse zwischen zwei Seitenplatten; der Bügel fällt in ihre Kerben, wenn der Code stimmt.",
  "mechanism.make": "Erstellen",
  "mechanism.refused": "{field} nimmt eine Zahl, mehr als 0.",
  "mechanism.refused.thickness":
    "Das Material eines Bausatzes ist {least} bis {most} mm stark.",
  "mechanism.refused.kerf": "Die Schnittfuge ist 0 bis 1 mm breit.",
  "mechanism.refused.wideKerf":
    "Die Schnittfuge ist so breit wie die Löcher von {most} mm: Gib die Breite des Schnitts an, etwa 0,15 mm.",
  "mechanism.refused.clearance": "Das Spiel ist 0 bis {most} mm.",
  "mechanism.refused.knuckles": "Ein Stiftscharnier hat 2 bis 15 Glieder.",
  "mechanism.refused.radius":
    "Der Radius eines Glieds ist mehr als 0 und höchstens 100 mm.",
  "mechanism.refused.pin":
    "Ein gekaufter Stift ist mehr als 0 und höchstens 50 mm dick.",
  "mechanism.refused.opening":
    "Ein Deckel öffnet um mehr als 0 und höchstens 180 Grad.",
  "mechanism.refused.thinKnuckles":
    "Die Glieder würden um den Stift brechen: {thickness} mm starkes Material braucht einen Radius von mindestens {least} mm.",
  "mechanism.refused.latch":
    "Der Riegel ist höchstens 100 mm breit und 500 mm lang und gleitet höchstens 200 mm weit.",
  "mechanism.refused.narrowBolt":
    "Der Riegel würde neben seinem Knauf brechen: {thickness} mm starkes Material braucht eine Breite von mindestens {least} mm.",
  "mechanism.refused.shortTravel":
    "Der Riegel gleitet weniger weit in die Falle, als das Material stark ist: Der Weg braucht mindestens {least} mm.",
  "mechanism.refused.shortBolt":
    "Der Riegel würde an den Enden des Schlitzes für den Knauf brechen: {thickness} mm starkes Material braucht eine Länge von mindestens {least} mm.",
  "mechanism.refused.diameter":
    "Die Scheiben haben mehr als 0 und höchstens 300 mm Durchmesser.",
  "mechanism.refused.smallDiscs":
    "Die Scheiben lassen zu wenig Platz für lesbare Ziffern: mindestens {least} mm Durchmesser.",
  "mechanism.refused.tight":
    "Was sich dreht oder gleitet, würde klemmen: Es braucht mindestens {least} mm Spiel.",
  "mechanism.refusedZero": "{field} nimmt eine Zahl, 0 oder mehr.",
  "mechanism.refusedCode": "Der Code nimmt 1 bis 6 Ziffern.",
  "living.title": "Biegescharnier nach Biegung",
  "living.line": "Linie der Biegung",
  "living.down": "Senkrecht durch das Teil",
  "living.across": "Waagerecht durch das Teil",
  "living.radius": "Radius der Biegung",
  "living.angle": "Winkel der Biegung",
  "living.hint":
    "Die Schlitze liegen, wo das Teil sich biegt: so lang wie die Mitte des {thickness} mm starken Materials um die Biegung und über beide Kanten hinaus. Ab einem Radius von etwa {free} mm lassen sie der Biegung Platz; eine engere spannt das Material, probiere sie also erst an einem Reststück.",
  "living.make": "Erstellen",
  "living.refused": "{field} nimmt eine Zahl, mehr als 0.",
  "living.refusedAngle":
    "Die Biegung nimmt einen Winkel über 0 und bis 360 Grad.",
  "living.refusedTight":
    "Eine Biegung von {radius} mm ist enger, als sich {thickness} mm starkes Material biegt: ein Radius von mindestens {thickness} mm.",
  "topper.title": "Tortenstecker",
  "topper.text": "Name",
  "topper.placeholder": "Alles Gute",
  "topper.font": "Schrift",
  "topper.height": "Höhe der Großbuchstaben",
  "topper.stakes": "Stäbe",
  "topper.oneStake": "Einer in der Mitte",
  "topper.twoStakes": "Zwei",
  "topper.stakeLength": "Länge der Stäbe",
  "topper.stakeWidth": "Breite der Stäbe",
  "topper.point": "Länge der Spitze",
  "topper.bar": "Leiste unter der Schrift",
  "topper.make": "Erstellen",
  "topper.empty": "Der Tortenstecker braucht einen Namen in einer Zeile.",
  "topper.none": "Diese Schrift hat keinen der Buchstaben.",
  "stretch.title": "Strecken",
  "stretch.axis": "Richtung",
  "stretch.down": "Nach unten",
  "stretch.across": "Quer",
  "stretch.by": "Um",
  "stretch.byHint": "20 länger, -20 kürzer",
  "stretch.at": "Schnitt bei",
  "stretch.auto": "Automatisch",
  "stretch.hint":
    "Alles hinter dem Schnitt verschiebt sich; nur gerade Linien dürfen ihn kreuzen, etwa die Stäbe eines Tortensteckers. Ohne Angabe schneidet Promptline in der Mitte der längsten geraden Strecke.",
  "stretch.make": "Strecken",
  "stretch.refusedBy":
    "Gib an, um wie viele mm gestreckt wird: mehr als 0 verlängert, weniger als 0 kürzt.",
  "stretch.refusedAt":
    "Der Schnitt nimmt eine Zahl in mm auf der Arbeitsfläche, oder er bleibt leer.",
  "slots.title": "Schlitze anpassen oder skalieren",
  "slots.scale": "Maßstab",
  "slots.width": "Breite",
  "slots.height": "Höhe",
  "slots.thickness": "Materialstärke",
  "slots.from": "Breite der Schlitze jetzt",
  "slots.none": "Keine Schlitze",
  "slots.fit": "Passung",
  "slots.fitKeep": "Wie gezeichnet",
  "slots.hint":
    "Schlitze bleiben so breit wie das Material und Laschen stehen so weit vor; alles andere skaliert. Bei einem Bausatz für eine andere Materialstärke lass die Größe leer: Nur seine Schlitze und Laschen richten sich dann nach dem Material. Eine Passung macht jeden Schlitz um so viel breiter als das Material.",
  "slots.make": "Anwenden",
  "slots.oneSize":
    "Gib eine Größe an, einen Maßstab in %, eine Breite oder eine Höhe, oder eine andere Materialstärke, als die Schlitze breit sind.",
  "slots.byNumbers":
    "Eine Box oder ein Bausatz zeichnet seine Schlitze aus seinen Zahlen: Ändere dort die Materialstärke im Inspektor.",
  "slots.noneSoWide":
    "Nichts Ausgewähltes hat einen Schlitz oder eine Lasche von etwa {size} mm, die sich ändern würde.",
  "slots.refused": "{field} nimmt eine Zahl, mehr als 0.",
  "slots.refusedFit":
    "Die Passung nimmt eine Zahl in mm, bei der die Schlitze breiter als 0 bleiben, oder sie bleibt leer.",
  "field.sides": "Seiten",
  "field.points": "Zacken",
  "field.stepUp": "Um 1 höher (Umschalt: 10, Alt: 0,1)",
  "field.stepDown": "Um 1 niedriger (Umschalt: 10, Alt: 0,1)",
  "field.radius": "Radius",
  "field.outer": "Außenradius",
  "field.inner": "Innenradius",
  "field.slit": "Schlitz",
  "field.bridge": "Steg",
  "field.spacing": "Abstand",
  "field.teeth": "Zähne",
  "field.module": "Modul",
  "field.bore": "Bohrung",
  "field.material": "Material",
  "field.slots": "Schlitze",
  "field.slotStep": "Schritt",
  "field.slotDepth": "Schlitztiefe",
  "field.boardLength": "Brettlänge",
  "field.boardBreadth": "Brettbreite",
  "field.tails": "Zinken",
  "field.tailDepth": "Zinkentiefe",
  "field.tailAngle": "Zinkenwinkel",
  "field.cupTop": "⌀ oben",
  "field.cupBottom": "⌀ unten",
  "field.cupHandle": "Griff",
  "field.screw": "Schraube",
  "field.screwLength": "Schraubenlänge",
  "field.nut": "Mutter",
  "field.nutThickness": "Mutterdicke",
  "field.nutAt": "Mutter bei",
  "field.tagLength": "Länge",
  "field.tagBreadth": "Breite",
  "field.tagCorner": "Ecken",
  "field.hole": "Loch",
  "field.diameter": "Durchmesser",
  "field.scallops": "Bögen",
  "field.slotLength": "Länge",
  "field.slotWidth": "Breite",
  "field.columns": "Spalten",
  "field.rows": "Zeilen",
  "field.knob": "Nasengröße (%)",
  "field.seed": "Variante",
  "field.frame": "Rahmen",
  "kind.polygon": "Vieleck",
  "kind.star": "Stern",
  "field.tabs": "Haltestege",
  "field.tabWidth": "Stegbreite",
  "refused.tabs":
    "Haltestege sind 1 bis 100, 0 für keine, jeder über 0 mm breit.",
  "inspector.outlineStroke": "Kontur in Fläche",
  "kind.hinge": "Biegescharnier",
  "kind.puzzle": "Puzzle",
  "kind.gear": "Zahnrad",
  "kind.comb": "Fugenkamm",
  "kind.dovetail": "Schwalbenschwanz",
  "kind.tslot": "T-Nut",
  "kind.tag": "Anhänger",
  "kind.coaster": "Untersetzer",
  "kind.slot": "Langloch",
  "raster.none": "Original",
  "raster.grey": "Graustufen",
  "raster.threshold": "Schwellwert",
  "raster.floyd-steinberg": "Floyd–Steinberg",
  "raster.atkinson": "Atkinson",
  "raster.jarvis": "Jarvis",
  "raster.stucki": "Stucki",
  "raster.ordered": "Geordnet",
  "raster.halftone": "Halbton",
  "raster.compare": "Vergleichen …",
  "adjust.title": "Anpassen",
  "adjust.reset": "Zurücksetzen",
  "field.cell": "Punktabstand",
  "compare.title": "Rastermethoden vergleichen",
  "compare.hint":
    "{name}, wie es mit {lines} Linien/mm auf {material} graviert. Ein Klick auf eine Methode übernimmt sie.",
  "compare.hintPlain":
    "{name}, wie es mit {lines} Linien/mm graviert. Ein Klick auf eine Methode übernimmt sie.",
  "compare.part":
    "Das Bild ist groß: verglichen wird seine Mitte von {width} × {height} mm.",
  "compare.views": "Ansicht",
  "compare.fit": "Ganz",
  "compare.real": "Echte Größe",
  "compare.zoom": "Zoom",
  "compare.working": "{done} von {all} fertig",
  "compare.ready": "Alle {all} fertig",
  "compare.chosen": "Gewählt",
  "compare.unreadable": "Promptline kann dieses Bild nicht lesen.",
  "compare.done": "Fertig",
  "compare.pan": "Ziehen zeigt einen anderen Ausschnitt.",
  "field.letterSpacing": "Zeichenabstand",
  "field.lineHeight": "Zeilenhöhe",
  "field.arc": "Bogenradius",
  "bend.title": "Biegen",
  "bend.down": "Nach unten",
  "bend.angle": "Winkel",
  "bend.hint":
    "Nach rechts biegt nach oben, nach links nach unten; in der Mitte gerade",
  "bend.radius": "Radius",
  "refused.bend": "Der Radius eines gebogenen Texts ist eine Länge über 0 mm.",
  "along.pick": "An Kurve",
  "along.pickHint":
    "Dann auf einen Pfad, ein Rechteck oder einen Kreis klicken, an dem der Text entlangläuft und dem er folgt",
  "along.label": "Läuft an {name} entlang",
  "along.release": "Von der Kurve lösen",
  "along.at": "Mitte bei",
  "along.offset": "Abstand",
  "along.flip": "Umdrehen",
  "helper.toggle": "Hilfsobjekt",
  "helper.hint": "Wird nicht exportiert, geschnitten oder geprüft",
  "reserve.toggle": "Fläche freihalten",
  "reserve.hint":
    "Ein Hilfsobjekt, das nie gelasert wird: Prüfung und Verschachteln halten Teile davon fern, etwa wo eine Klemme das Material hält",
  "arcFrom.pick": "Radius übernehmen",
  "arcFrom.pickHint":
    "Dann auf einen Kreis, eine Ellipse oder einen gebogenen Pfad klicken, dessen Radius der Text an seinem Platz übernimmt",
  "arcFrom.label": "Radius von {name}",
  "arcFrom.release": "Radius so behalten",
  "arcFrom.offset": "Abstand",
  "refused.arcFrom":
    "Radius und Abstand ergeben mehr als 0 mm, der Abstand höchstens 1000 mm.",
  "refused.along":
    "Die Mitte nimmt 0 bis 100 %, der Abstand zur Kurve höchstens 1000 mm.",
  "textAlign.title": "Zeilen",
  "boolean.title": "Kombinieren",
  "textAlign.left": "Links",
  "textAlign.center": "Mitte",
  "textAlign.right": "Rechts",
  "refused.lineHeight": "Die Zeilenhöhe nimmt eine Zahl über 0, etwa 1,2.",
  "raster.invert": "Invertieren",
  "raster.levels": "Tonwerte automatisch",
  "raster.optimize": "Für Gravur optimieren",
  "field.sharpen": "Schärfe",
  "field.linesPerMm": "Linien/mm",
  "field.threshold": "Schwellwert",
  "field.brightness": "Helligkeit",
  "field.contrast": "Kontrast",
  "field.gamma": "Gamma",
  "refused.raster":
    "Helligkeit und Kontrast nehmen -100 bis 100, Gamma 0,1 bis 10, Schärfe 0 bis 3, der Schwellwert 0 bis 255, die Linien/mm 1 bis 50 und der Punktabstand 0,2 bis 5 mm.",
  "kind.box": "Box mit Fingerzinken",
  "field.boxWidth": "Breite",
  "field.depth": "Tiefe",
  "field.boxHeight": "Höhe",
  "field.thickness": "Materialstärke",
  "field.finger": "Zinkenbreite",
  "field.kerf": "Fuge",
  "kind.topper": "Tortenstecker",
  "field.topperText": "Name",
  "field.topperHeight": "Höhe",
  "field.stakes": "Stäbe",
  "field.stakeLength": "Länge",
  "field.stakeWidth": "Breite",
  "field.point": "Spitze",
  "inspector.topperBar": "Leiste unter der Schrift",
  "inspector.hinged": "Deckel zum Klappen",
  "inspector.mechanismEdit": "Maße ändern …",
  "refused.topper":
    "Ein Tortenstecker nimmt einen Namen in einer Zeile, 1 oder 2 Stäbe, Höhe und Stäbe über 0 mm und eine Spitze kürzer als die Stäbe.",
  "inspector.letters": "Buchstaben",
  "field.lettersWidth": "Breite",
  "inspector.lettersStencil": "Stege",
  "inspector.lettersWeld": "Verbinden",
  "inspector.lettersBar": "Leiste",
  "letters.none": "Keiner der Buchstaben hat eine Insel zu halten",
  "letters.noWeld": "Die Buchstaben lassen sich nicht verbinden",
  "inspector.lid": "Deckel",
  "inspector.outer": "Außenmaße",
  "refused.box":
    "Die Box nimmt Maße größer als ihr Material, eine Materialstärke über 0 mm, Zinken mindestens so breit wie diese und eine Schnittfuge ab 0 mm.",
  "field.foldLength": "Länge",
  "field.foldWidth": "Breite",
  "field.foldHeight": "Höhe",
  "field.board": "Karton",
  "field.glueFlap": "Lasche",
  "field.cardWidth": "Kartenbreite",
  "field.cardHeight": "Kartenhöhe",
  "refused.folding":
    "Die Maße sind mm über 0; der Karton dünner als ein Viertel von Länge und Breite, die Lasche höchstens so breit wie die Breite.",
  "inspector.repeat": "Wiederholen",
  "inspector.nest": "Auf der Arbeitsfläche verschachteln",
  "inspector.nestTurn": "Teile drehen",
  "field.nest.gap": "Abstand",
  "field.nest.margin": "Rand",
  "hint.nest.gap":
    "Der Platz zwischen den Teilen in mm, 0 bis 100; die Prüfung warnt vor Teilen zum Schneiden, die näher als 1 mm liegen",
  "hint.nest.margin":
    "Der Platz zu den Rändern der Arbeitsfläche in mm, 0 bis 100",
  "inspector.nestLeast":
    "Die Teile liegen mindestens {gap} mm auseinander: Der Laser brennt neben jedem {kerf} mm weg.",
  "inspector.fitText": "Text einpassen",
  "inspector.fitTextLines": "Umbrechen",
  "fitText.none": "Der Text passt in keiner Größe in die Form",
  "inspector.alignTitle": "Ausrichten und verteilen",
  "inspector.alignTitleOne": "An der Arbeitsfläche ausrichten",
  "inspector.alignTitleTwo": "Ausrichten",
  "link.title": "Verknüpfen",
  "hint.machine":
    "Die Arbeitsfläche zum Arbeitsbereich des {name} machen: {width} × {height} mm, nach dem sich Export und Prüfung richten",
  "hint.plateMachine":
    "Platte {at} auf dem {name} machen: {width} × {height} mm, nach denen sich ihre Prüfung, ihre Prozesse und ihre Datei für xTool Studio richten",
  "hint.plateLikeFirst":
    "Platte {at} wieder auf der Maschine von Platte 1 machen",
  "hint.twoSided":
    "Legt nach Platte {at} eine Platte für die Rückseite an: Zeichne die Rückseite dort auf ihre Teile, die sie gewendet zeigt. Der erste Auftrag graviert die Vorderseite, dann wendest du den Rohling, und der zweite graviert die Rückseite und schneidet die Teile aus",
  "hint.turnSideways":
    "Der Rohling wird um seine senkrechte Mittellinie gewendet: Links wird rechts",
  "hint.turnUpsideDown":
    "Der Rohling wird um seine waagerechte Mittellinie gewendet: Oben wird unten",
  "hint.alignJig":
    "Der erste Auftrag schneidet den Rohling zuletzt aus dem Blatt; das Blatt bleibt liegen und hält den gewendeten Rohling in seinem Loch",
  "hint.alignFrame":
    "Der erste Auftrag ritzt vier Ecken um den Rohling auf die Unterlage, in die der Rohling gewendet zurückkommt",
  "hint.oneSide":
    "Platte {at} wird wieder einseitig graviert; die Platte ihrer Rückseite geht, wo sie leer ist",
  "hint.removeMachine":
    "Diese eigene Maschine löschen; die Arbeitsfläche behält ihre Größe",
  "hint.saveMachine":
    "Diese Größe als eigene Maschine neben denen von xTool behalten, mit feinstem Detail und Linien je mm",
  "hint.swap": "Breite und Höhe tauschen: Hoch- oder Querformat",
  "hint.fit":
    "Die Arbeitsfläche an die Zeichnung anpassen, mit {margin} mm Rand",
  "hint.rasterNone": "Das Bild unverändert in Graustufen gravieren",
  "hint.rasterGrey": "In Graustufen gravieren, über die Leistung des Lasers",
  "hint.rasterThreshold":
    "Nur Schwarz und Weiß: alles Dunklere als der Schwellwert wird gebrannt",
  "hint.rasterFloyd": "Fein verteilte Punkte, für Fotos: das weichste Ergebnis",
  "hint.rasterAtkinson":
    "Punkte mit mehr Kontrast, für Zeichnungen und helle Bilder",
  "hint.rasterJarvis":
    "Punkte über zwei Zeilen verteilt (Jarvis, Judice und Ninke): ruhig in gleichmäßigen Grautönen",
  "hint.rasterStucki":
    "Punkte über zwei Zeilen verteilt (Stucki): ruhig und etwas schärfer",
  "hint.rasterOrdered":
    "Punkte in einem regelmäßigen Raster, wie ein Zeitungsdruck",
  "hint.rasterHalftone":
    "Runde Punkte in einem schrägen Raster, die mit dem Dunkel wachsen, wie im Druck",
  "hint.rasterCompare":
    "Das Bild in jeder Methode nebeneinander zeigen, wie es graviert; ein Klick übernimmt eine",
  "hint.rasterReset":
    "Helligkeit, Kontrast, Gamma und Schärfe zurück auf neutral",
  "hint.rasterInvert":
    "Hell und dunkel tauschen, z. B. für dunkle Materialien wie Schiefer",
  "hint.rasterLevels":
    "Die Grautöne strecken, sodass das Dunkelste schwarz und das Hellste weiß wird",
  "hint.rasterOptimize":
    "Auf einmal einstellen, was den meisten Fotos passt: Tonwerte, Kontrast, schärfer und Floyd–Steinberg",
  "hint.trace":
    "Die dunklen Formen des Bildes in Pfade umwandeln, die der Laser schneiden oder ritzen kann",
  "hint.traceColors":
    "Jede Farbe des Bildes in eine eigene Zeichnung umwandeln",
  "hint.crop":
    "Das Bild auf einen Ausschnitt zuschneiden: zum Rahmen darüberziehen",
  "hint.removeBackground":
    "Das Motiv des Bildes freistellen und den Rest durchsichtig machen, hier auf dem Computer: einen einfarbigen Hintergrund von den Rändern her, jeden anderen mit ISNet",
  "hint.nest":
    "Die gewählten Teile nach ihrer Form ineinander verschachteln, damit möglichst wenig Verschnitt entsteht; was auf einem Teil liegt, etwa Löcher und Text, geht mit",
  "hint.nestTurn":
    "Die Teile dürfen sich gradweise drehen, damit sie so eng wie möglich liegen; ohne nur um 180°, was die Maserung des Holzes erhält",
  "hint.fitText":
    "Den Text so groß machen, wie er in die Form passt, 2 mm vom Rand, in ihrer Mitte",
  "hint.fitTextLines":
    "Die Wörter dürfen auf bis zu 3 Zeilen umbrechen, wo sie dadurch größer werden",
  "hint.lettersStencil":
    "Die Inseln der Buchstaben, etwa die Mitte eines O, mit Stegen dieser Breite halten, wie eine Schablone sie braucht",
  "hint.lettersWeld":
    "Die Buchstaben zu einem Teil verbinden: vereint, wo sie sich berühren, sonst mit Verbindern dieser Breite",
  "hint.lettersBar":
    "Zusätzlich über eine Leiste auf ihrer Grundlinie verbinden",
  "hint.topperBar":
    "Die Buchstaben über eine Leiste auf ihrer Grundlinie verbinden",
  "hint.outlineStroke":
    "Die Linie in eine Fläche ihrer Breite umwandeln, damit der Laser ihren Umriss schneidet",
  "hint.lettering":
    "Ein anderer Name im selben Stil, als Bild gezeichnet und zum Umriss gemacht",
  "hint.names":
    "Jeder Name einer Liste in dieses Motiv gezeichnet und auf die Platten gelegt",
  "hint.code":
    "Inhalt, Art, Größe oder Optionen des Codes ändern; ein Doppelklick öffnet ihn ebenso",
  "hint.boxLid": "Einen Deckel als siebte Platte hinzufügen",
  "hint.boxOuter": "Die Maße sind die Außenmaße der Box, nicht ihre Innenmaße",
  "hint.boxHinged":
    "Der Deckel ohne Zinken, zum Klappen an einem Stiftscharnier, das „In 3D zusammensetzen“ hinten anbringt",
  "hint.mechanismEdit":
    "Öffnet sein Blatt mit seinen Maßen; Erstellen zeichnet seine Teile neu, wo sie liegen",
  "hint.repeatGrid": "Die Auswahl in Zeilen und Spalten wiederholen",
  "hint.repeatCircle": "Die Auswahl im Kreis um einen Mittelpunkt wiederholen",
  "hint.contourOut":
    "Eine Linie in diesem Abstand außen um die Form ziehen, z. B. als Sticker-Rand",
  "hint.contourIn": "Eine Linie in diesem Abstand innerhalb der Form ziehen",
  "hint.contourHoles":
    "Auch um die Löcher dessen schneiden, was das Bild zeigt, etwa das Innere eines a; Krümel unter 1 mm² bleiben weg",
  "hint.parameterAdd":
    "Einen benannten Wert wie die Materialstärke anlegen, den Maße und Formeln nutzen können",
  "layers.processHint":
    "Was der Laser mit dieser Ebene macht: gravieren, ritzen oder schneiden",
  "layers.materialHint":
    "Das Material, das du laserst: es bestimmt Leistung und Geschwindigkeit jeder Ebene",
  "start.blankHint": "Eine leere Arbeitsfläche, ohne den Chat",
  "start.sampleHint": "Ein fertiges Projekt zum Umsehen",
  "pick.cancel": "Abbrechen",
  "inspector.nestLeft":
    "{count} {count:Teil passte|Teile passten} nicht auf die Arbeitsfläche und {count:bleibt, wo es ist|bleiben, wo sie sind}.",
  "inspector.nestKept":
    "{count} {count:Teil bleibt auf seiner|Teile bleiben auf ihrer} zweiseitigen Platte, weil dort {count:seine|ihre} Rückseite graviert wird.",
  "inspector.grid": "Als Gitter",
  "inspector.circle": "Im Kreis",
  "field.repeat.columns": "Spalten",
  "field.repeat.rows": "Zeilen",
  "field.repeat.gap": "Abstand",
  "field.repeat.count": "Anzahl",
  "field.repeat.radius": "Radius",
  "refused.machineName": "Eine Maschine hat einen Namen mit 1 bis 60 Zeichen.",
  "refused.machineNumber": "Erlaubt ist eine Zahl von {low} bis {high}.",
  "refused.repeat":
    "Wiederholen nimmt ganze Zahlen ab 1, die mindestens eine Kopie ergeben, einen Abstand in mm und einen Radius über 0 mm.",
  "align.left": "Linksbündig ausrichten",
  "align.center": "Horizontal zentrieren",
  "align.right": "Rechtsbündig ausrichten",
  "align.top": "Oben ausrichten",
  "align.middle": "Vertikal zentrieren",
  "align.bottom": "Unten ausrichten",
  "align.horizontal": "Horizontal verteilen",
  "align.vertical": "Vertikal verteilen",
  "refused.shape":
    "Die Form nimmt 3 bis 360 Ecken und Radien über 0 mm; ein Scharnier Längen über 0 mm, seine Stege kürzer als seine Schlitze.",
  "parameters.title": "Parameter",
  "parameters.hint":
    "Zahlenfelder nehmen Formeln daraus, etwa =Breite/2 - Kerf: Wer = oder einen Namen tippt, bekommt sie zur Auswahl. Ändert sich ein Parameter, ändert sich jedes Feld, das ihn nennt.",
  "parameters.name": "Name",
  "parameters.rename": "Name von {name}",
  "parameters.renameHint":
    "Ein anderer Name hier ändert jede Formel, die ihn enthält.",
  "parameters.expression": "Wert",
  "inspector.keepRatio": "Seitenverhältnis beibehalten",
  "refused.gone": "Das Objekt ist nicht mehr da.",
  "refused.locked":
    "{name} ist gesperrt oder liegt auf einer gesperrten Ebene: Entsperre das zuerst.",
  "refused.noOutline": "Keines der Objekte hat einen Umriss zum Schneiden.",
  "refused.plates":
    "{count} weitere Platten sind zu viele: Eine Zeichnung hat höchstens {most}.",
  "refused.presets":
    "Ein Prozess eines Materials behält höchstens {most} Presets: Lösche zuerst eines.",
  "refused.stretchFlat":
    "Der Pfad ist zu einer Linie zusammengedrückt und hat keine Länge zum Strecken.",
  "refused.stretchNothing":
    "Keine Linie des Pfads kreuzt den Schnitt bei {at} mm, dort streckt sich nichts.",
  "refused.stretchCurve":
    "Eine Kurve kreuzt den Schnitt bei {at} mm, das dürfen nur gerade Linien: Schneide dort, wo gerade Linien laufen, etwa entlang eines Stabs.",
  "refused.stretchFold":
    "Die geraden Linien bei {at} mm laufen {room} mm ohne Ecke, dort lässt sich der Pfad nur um weniger als das kürzen.",
  "refused.stretchNone":
    "{name} hat keine Stelle, die nur gerade Linien kreuzen, und lässt sich in dieser Richtung nicht strecken.",
  "refused.living":
    "Diese Zahlen ergeben kein Scharnier: Das Teil ist quer zur Biegung zu schmal für Schlitze in so starkem Material, oder die Biegung ist zu eng.",
  "refused.livingEdge":
    "Die Biegung braucht {flex} mm, {name} ist dort aber nur {length} mm lang: Biege weniger oder um einen kleineren Radius.",
  "refused.stickerContour":
    "Der Sticker braucht eine geschlossene Kontur zum Schneiden: Mach aus dem Motiv zuerst einen Sticker, oder wähle seine Kontur mit aus.",
  "refused.sheetLarge":
    "Der Bogen von {width} × {height} mm ist größer als die Arbeitsfläche.",
  "refused.stickerLarge":
    "Der Sticker ist größer als der Bogen innerhalb seiner Ränder.",
  "refused.peelBorder":
    "Der Abziehrand des Stickers lässt sich nicht berechnen: Nimm eine Lasche oder keine Abziehhilfe.",
  "refused.vinylPicture":
    "{name} ist ein Bild und lässt sich nicht aus Folie schneiden: Zeichne es zuerst in Farben nach.",
  "refused.vinylVariant":
    "Nimm zuerst eine Variante: Jede Farbe kommt auf eine eigene Platte, und dort liegen jetzt die Varianten.",
  "refused.ironNone":
    "Keine Ebene schneidet etwas zum Aufbügeln: Schneide das Motiv zuerst als Flexfolie, oder wähle bei einer Ebene, die schneidet, als was sie aufgebügelt wird.",
  "refused.ironWide":
    "Das Motiv ist {width} mm breit, mehr als {share} % der {garment} mm des Kleidungsstücks: Mach es kleiner, oder setze es auf die Brust oder den Rücken.",
  "refused.ironNotch":
    "Teil {number} von {name} ist bedruckt und passt in mehr als einer Lage in sein Fenster, und sein Schnitt lässt um den Druck keine {margin} mm für eine Kerbe: Schneide es mindestens 2 mm außerhalb des Drucks.",
  "refused.ironOver":
    "Teil {number} von {name} ragt über {edge} oder die Kerbe des Mittelbruchs: Setze das Motiv weiter weg davon.",
  "refused.ironLarge":
    "Die Schablone misst {width} × {height} mm, mehr als die {areaWidth} × {areaHeight} mm, die der X1 schneidet: Mach das Motiv kleiner, oder setze es näher an {edge}.",
  "refused.ironLargeC1":
    "Die Schablone misst {width} × {height} mm, mehr als die {areaWidth} × {areaHeight} mm, die der C1 schneidet: Mach das Motiv kleiner, setze es näher an {edge}, oder nimm eine Schablone aus Sperrholz vom X1.",
  "ironTemplate.edge.neck": "den Kragen",
  "ironTemplate.edge.brim": "den Schirm",
  "ironTemplate.edge.straight": "den Rand",
  "ironTemplate.refused": "{field}: eine Zahl von {least} bis {most} mm.",
  "refused.repeatMany": "Eine Wiederholung erstellt höchstens {most} Objekte.",
  "refused.spread": "Die Anzahl ist eine ganze Zahl von 2 bis {most}.",
  "parameters.none":
    "Noch keine Parameter: lege einen unter der Arbeitsfläche an, ohne Auswahl.",
  "parameters.add": "Hinzufügen",
  "parameters.remove": "{name} entfernen",
  "refused.formulaOne": "Eine Formel gilt für ein Objekt: Wähle nur eines aus.",
  "formula.empty": "Die Formel ist leer.",
  "formula.comma":
    "Ein Komma schreibt nur eine Dezimalzahl: Trenne Werte mit einem Semikolon, etwa max(10; 5).",
  "formula.unknownSign":
    "Die Formel hat ein Zeichen, das sie nicht kennt: {sign}",
  "formula.endsBeforeValue":
    "Die Formel endet, wo sie eine Zahl oder einen Namen braucht.",
  "formula.endsBefore": "Die Formel endet, wo sie {sign} braucht.",
  "formula.needsValue":
    "In der Formel steht {found}, wo sie eine Zahl oder einen Namen braucht.",
  "formula.needs": "In der Formel steht {found}, wo sie {sign} braucht.",
  "formula.goesOn": "In der Formel steht {found}, wo sie enden sollte.",
  "formula.noParameter": "Die Zeichnung hat keinen Parameter {name}.",
  "formula.dividesByZero": "Die Formel teilt durch 0.",
  "formula.noFunction": "Die Formel kennt keine Funktion {name}.",
  "formula.takes": "{name} nimmt {count} {count:Wert|Werte}.",
  "formula.takesMore":
    "{name} nimmt zwei Werte oder mehr, getrennt mit einem Semikolon: {name}(10; 5).",
  "formula.notFinite": "Die Formel ergibt keine endliche Zahl.",
  "formula.loop": "Die Parameter verweisen im Kreis aufeinander: {chain}.",
  "formula.nameTaken": "Es gibt schon einen Parameter {name}.",
  "formula.nameIsNumber":
    "{name} ist in Formeln selbst eine Zahl. Nimm einen anderen Namen.",
  "formula.name":
    "Ein Name eines Parameters besteht aus Buchstaben, Ziffern und Unterstrichen und beginnt mit einem Buchstaben: {name}",
  "formula.shapeRefuses": "Die Form nimmt {value} für {key} nicht an.",
  "formula.noShape": "{name} ergibt mit {numbers} keine Form.",
  "formula.noWidth":
    "{name} würde {value} mm breit; eine Breite ist größer als 0.",
  "formula.noHeight":
    "{name} würde {value} mm hoch; eine Höhe ist größer als 0.",
  "formula.noRadius":
    "{name} hätte Ecken von {value} mm; ein Radius ist 0 oder mehr.",
  "refused.formulaSize":
    "Eine Formel der Größe nimmt ein Rechteck, eine Ellipse oder ein Bild.",
  "refused.formulaCorners": "Eine Formel des Eckenradius nimmt ein Rechteck.",
  "textTool.default": "Text",
  "field.text": "Text",
  "field.fontSize": "Größe",
  "field.capHeight": "Versalhöhe",
  "refused.text": "Der Text braucht ein Zeichen, das sich zeichnen lässt.",
  "inspector.point": "Punkt",
  "constraints.side": "Seite zum nächsten Punkt",
  "constraints.horizontal": "Waagerecht",
  "constraints.vertical": "Senkrecht",
  "constraints.length": "Länge",
  "constraints.keep": "Halten",
  "constraints.keepLength": "Länge halten",
  "constraints.keepAngle": "Winkel halten",
  "constraints.loading": "Der Löser der Bedingungen lädt noch.",
  "constraints.freedom": "Offene Freiheitsgrade, ohne die Lage: {count}",
  "constraints.determined": "Vollständig bestimmt, bis auf die Lage",
  "constraints.freedomPlaced": "Offene Freiheitsgrade: {count}",
  "constraints.determinedPlaced": "Vollständig bestimmt",
  "constraints.list": "Bedingungen",
  "follow.label": "Folgt Seite {side} von {path} bei {share} %",
  "follow.labelOffset":
    "Folgt Seite {side} von {path} bei {share} %, {offset} mm daneben",
  "follow.pick": "An eine Seite heften",
  "follow.pickHint":
    "Dann auf eine Seite eines Pfads, Rechtecks oder Kreises klicken, auf der das Objekt seine Mitte hält",
  "follow.release": "Von der Seite lösen",
  "centre.label": "Mittig auf {name}",
  "centre.labelOffset": "Mittig auf {name}, {dx} mm rechts, {dy} mm tiefer",
  "centre.pick": "Auf ein Objekt zentrieren",
  "centre.pickHint":
    "Dann auf das Objekt klicken, auf dessen Mitte dieses seine Mitte hält",
  "centre.release": "Von der Mitte lösen",
  "centre.mark": "Mitte",
  "follow.at": "Position",
  "follow.offset": "Abstand",
  "follow.turn": "Drehung",
  "follow.count": "Anzahl",
  "follow.spread": "Entlang der Seite verteilen",
  "follow.spreadHint":
    "Kopien des Objekts, mit ihm gleichmäßig entlang seiner Seite, jede folgt der Seite",
  "follow.turnFree": "eigene",
  "follow.turnHint":
    "Der Winkel zur Seite, den das Objekt hält, wenn die Seite sich dreht; leer behält seinen eigenen Winkel",
  "refused.follow":
    "Entlang nimmt 0 bis 100 %, quer höchstens 1000 mm in jede Richtung, die Drehung höchstens 360°.",
  "constraints.remove": "Entfernen: {what}",
  "constraints.item.horizontal": "Seite {side}: waagerecht",
  "constraints.item.vertical": "Seite {side}: senkrecht",
  "constraints.item.length": "Seite {side}: {length} mm lang",
  "constraints.item.parallel": "Seite {side}: parallel zu Seite {other}",
  "constraints.item.perpendicular":
    "Seite {side}: rechtwinklig zu Seite {other}",
  "constraints.item.equal": "Seite {side}: so lang wie Seite {other}",
  "constraints.item.angle": "Seite {side}: {angle}° zu Seite {other}",
  "constraints.item.pin": "Punkt {point}: festgehalten",
  "constraints.item.pinOn": "Punkt {point}: an {name} geheftet",
  "constraints.item.coincident": "Punkt {point}: auf Punkt {other}",
  "constraints.item.distance": "Punkt {point}: {length} mm von Punkt {other}",
  "constraints.item.symmetric":
    "Punkt {point}: gespiegelt zu Punkt {other} an Seite {axis}",
  "constraints.item.tangent": "Punkt {point}: Kurven tangential",
  "constraints.pinOn": "Anheften an …",
  "constraints.pinOnHint":
    "Heftet den Punkt an einen Punkt eines anderen Objekts: eine Ecke, einen Punkt eines Pfads oder die Mitte einer Ellipse. Er folgt dem Objekt, wohin es auch geht.",
  "constraints.coincident": "Auf Punkt",
  "constraints.distance": "Abstand",
  "constraints.keepDistance": "Abstand halten",
  "constraints.symmetric": "Symmetrisch",
  "constraints.tangent": "Tangential",
  "constraints.tangentHint":
    "Hält die Kurven, die sich am Punkt treffen, in einer Linie, ohne Knick.",
  "constraints.pickPoint": "Klicke den anderen Punkt des Pfads.",
  "constraints.pickAxis":
    "Klicke den Punkt, mit dem die Seite beginnt, an der gespiegelt wird.",
  "constraints.pickObject":
    "Klicke einen Punkt eines anderen Objekts: eine Ecke, einen Punkt eines Pfads oder die Mitte einer Ellipse.",
  "constraints.noObjectPoint": "Dort liegt kein Punkt eines anderen Objekts.",
  "constraints.point": "Dieser Punkt",
  "constraints.pin": "Festhalten",
  "constraints.pinHint":
    "Hält den Punkt an seiner Stelle; die anderen Punkte bewegen sich um ihn, damit jede Bedingung hält.",
  "constraints.parallel": "Parallel",
  "constraints.perpendicular": "Rechtwinklig",
  "constraints.equal": "Gleich lang",
  "constraints.angle": "Winkel",
  "constraints.pick": "Klicke den Punkt, mit dem die andere Seite beginnt.",
  "field.pointX": "X",
  "field.pointY": "Y",
  "menu.group": "Gruppieren",
  "menu.ungroup": "Gruppierung aufheben",
  "groups.base": "Gruppe",
  "tree.rename":
    "Doppelklick zum Umbenennen; der Name ist ein Alias, den auch der Chat kennt",
  "tree.refer": "{name} als Verweis zum Chat hinzufügen",
  "tree.taken":
    "Den Namen „{name}“ trägt schon ein anderes Objekt oder eine Gruppe.",
  "tree.fold": "Gruppe einklappen",
  "tree.unfold": "Gruppe ausklappen",
  "menu.union": "Vereinen",
  "menu.subtract": "Subtrahieren",
  "menu.intersect": "Schnittmenge",
  "menu.exclude": "Ausschließen",
  "inspector.contour": "Versatz",
  "inspector.spacing": "Abstand",
  "inspector.space.horizontal": "Nebeneinander, mit dem Abstand",
  "inspector.space.vertical": "Untereinander, mit dem Abstand",
  "inspector.round": "Ecken abrunden",
  "inspector.roundAct": "Abrunden",
  "inspector.outside": "Außen",
  "inspector.inside": "Innen",
  "inspector.contourHoles": "Innen auch",
  "inspector.contourOf": "Kontur von {name}",
  "inspector.trace": "Nachzeichnen",
  "inspector.generated": "Erzeugt von {provider}: „{prompt}“",
  "inspector.generatedModel": "Erzeugt von {provider} mit {model}: „{prompt}“",
  "provider.chatgpt": "ChatGPT über Codex",
  "provider.openai": "der OpenAI-API",
  "provider.google": "der Gemini-API von Google",
  "provider.openrouter": "OpenRouter",
  "inspector.generatedCost": "{said} Es kostete {cost}.",
  "inspector.vectorize": "Für Laser vektorisieren …",
  "hint.vectorize":
    "Das Bild in glatte Vektorlinien zum Schneiden, Gravieren oder Ritzen umwandeln; die KI kann es vorher aufbereiten",
  "inspector.layered": "Schichtbild …",
  "hint.layered":
    "Macht aus dem Bild Sperrholzplatten zum Schneiden und Stapeln, dunkle Stellen tief, helle hoch.",
  "layered.title": "Schichtbild",
  "layered.hint":
    "Das Bild als Sperrholzplatten zum Schneiden und Stapeln: die unterste eine volle Platte, jede höhere schneidet mehr vom Dunklen weg. Jede Platte außer der obersten trägt ihre Nummer graviert in einer Ecke ihres Rahmens.",
  "layered.count": "Schichten",
  "layered.mode": "Schichten aus",
  "layered.modeLevels": "Helligkeitsstufen",
  "layered.modeTones": "Farbtönen des Bildes",
  "layered.frame": "Rahmen (mm)",
  "layered.preview": "Die Schichten gestapelt",
  "layered.make": "Schichten erstellen",
  "layered.oneTone": "Das Bild hat nur einen Ton: Es ergibt keine Schichten.",
  "layered.refusedFrame": "Der Rahmen ist {narrowest} bis {widest} mm breit.",
  "layered.sheet": "Schicht {number}",
  "menu.inlay": "Intarsie erstellen …",
  "menu.split": "In Stücke teilen …",
  "inspector.inlay": "Intarsie …",
  "hint.inlay":
    "Schneidet die Formen als Taschen aus der Grundplatte und als Einlagen aus einem zweiten Material, die sie füllen.",
  "inlay.title": "Intarsie erstellen",
  "inlay.hint":
    "Jede Form wird zur Tasche in der Grundplatte und zur Einlage aus dem zweiten Material, die sie füllt. Die Fuge jedes Materials wird ausgeglichen, damit beide genau in der Größe der Form herauskommen; die Einlagen kommen auf eine eigene Platte.",
  "inlay.base": "Grundplatte",
  "inlay.baseKerf": "Fuge der Grundplatte",
  "inlay.insert": "Einlage",
  "inlay.insertKerf": "Fuge der Einlage",
  "inlay.fit": "Passung",
  "inlay.tight": "Stramm",
  "inlay.loose": "Locker",
  "inlay.fitExact": "Genau",
  "inlay.fitTight": "{mm} mm stramm",
  "inlay.fitLoose": "{mm} mm locker",
  "inlay.corners":
    "Spitze Ecken: {count}. Der Laser rundet sie in den Taschen ab, die Einlagen stünden bis zu {depth} mm über.",
  "inlay.round": "Spitze Ecken abrunden",
  "inlay.numbers": "Nummern gravieren",
  "inlay.summary":
    "Taschen in {base}: {count}. Die Einlagen aus {insert} kommen auf Platte {plate}.",
  "inlay.skipped": "Zu dünn für eine Tasche, bleibt wie es ist: {names}.",
  "inlay.make": "Intarsie erstellen",
  "inlay.layerBase": "Grundplatte",
  "inlay.layerInsert": "Einlage",
  "inlay.layerBaseNumbers": "Grundplatte · Nummern",
  "inlay.layerInsertNumbers": "Einlage · Nummern",
  "inlay.pocket": "Tasche {number}",
  "inlay.insertPart": "Einlage {number}",
  "inlay.refused.shapes":
    "Wähle eine Form für die Intarsie: ein Rechteck, eine Ellipse, einen geschlossenen Pfad oder einen Text.",
  "inlay.refused.variants": "Die Zeichnung hat Varianten: Wähle zuerst eine.",
  "inlay.refused.plates":
    "Die Zeichnung belegt schon die meisten Platten, für die Einlagen bleibt keine.",
  "inlay.refused.thin":
    "Von den Formen bleibt nichts übrig, wenn die Fuge ausgeglichen ist.",
  "inlay.refused.kerf": "Jede Fuge ist 0 bis {most} mm breit.",
  "inlay.refused.material": "Wähle Materialien, die der Laser schneidet.",
  "vectorize.title": "Für den Laser vektorisieren",
  "vectorize.hint":
    "Die dunklen Formen des Bildes werden zu glatten Kurven auf einer Gravur-Ebene, oder ihre Mittellinien zu Linien auf einer Ritz-Ebene. In Farben wird aus jeder Farbe eine eigene Zeichnung.",
  "vectorize.mode": "Ergebnis",
  "vectorize.modeOutline": "Umrisse (gravieren, schneiden)",
  "vectorize.modeCenterline": "Mittellinien (ritzen)",
  "vectorize.modeColors": "In Farben (Vinyl, Ebenen)",
  "vectorize.colors": "Farben",
  "vectorize.colorsHint":
    "Höchstens so viele Farben, mit dem Papier, das wegbleibt; die weichen Kanten zwischen zweien gehen an diese",
  "vectorize.colorsMade": "{count} {count:Farbe|Farben} außer dem Papier.",
  "vectorize.swatches": "Die Farben der Zeichnungen",
  "vectorize.prepare": "Mit KI vorbereiten",
  "vectorize.prepareNone": "Nein, so wie es ist",
  "vectorize.prepareLineArt": "Als Strichzeichnung",
  "vectorize.prepareSilhouette": "Als Silhouette",
  "vectorize.prepareHint":
    "Eine Silhouette macht das Fenster selbst mit ISNet, eine Strichzeichnung mit einem Modell für Strichzeichnungen, beides hier auf dem Computer; nur wo das nicht geht, macht sie der Assistent im Chat mit dem Bildmodell",
  "vectorize.work": "Zum",
  "vectorize.workEngrave": "Gravieren der Fläche",
  "vectorize.workCut": "Schneiden am Umriss",
  "vectorize.what": "Nachzeichnen",
  "vectorize.whatDark": "Was dunkel ist",
  "vectorize.whatShape": "Die ganze Form",
  "vectorize.whatHint":
    "Automatisch nimmt bei Strichzeichnungen, was dunkel ist, und bei einem Schild oder einer Silhouette auf klarem oder einfarbigem Grund die ganze Form, auch helles Holz.",
  "vectorize.exact": "Kreise und Geraden exakt",
  "vectorize.exactHint":
    "Ein Ring, den das Bild oval zeichnet, wird ein echter Kreis, die Kanten eines Balkens werden gerade. Buchstaben behalten ihre Kurven.",
  "vectorize.smoothness": "Glättung",
  "vectorize.fine": "Fein",
  "vectorize.medium": "Mittel",
  "vectorize.strong": "Stark",
  "vectorize.threshold": "Dunkel unter",
  "vectorize.thresholdHint":
    "Der Grauwert von 0 (schwarz) bis 255 (weiß), unter dem ein Pixel als dunkel zählt",
  "vectorize.automatic": "Automatisch",
  "vectorize.automaticHint":
    "In der Mitte zwischen Farbe und Papier dieses Bildes, auch bei blassem Bleistift oder dem Foto eines Blattes",
  "vectorize.speck": "Krümel weglassen bis (mm²)",
  "vectorize.speckHint":
    "Kleinere Formen und Löcher bleiben weg, etwa das Korn eines Scans",
  "vectorize.preview": "Die Zeichnung über dem Bild",
  "vectorize.previewing": "Wird gezeichnet …",
  "vectorize.noPreview":
    "Mit KI wird das Bild erst vorbereitet, darum zeigt sich die Zeichnung erst danach.",
  "vectorize.size":
    "{shapes} {shapes:Form|Formen}, {points} {points:Punkt|Punkte}.",
  "vectorize.manyShapes":
    "Das ist viel für den Laser: Lass mehr Krümel weg, glätte stärker oder graviere das Bild, wie es ist.",
  "vectorize.keep": "Bild behalten",
  "vectorize.svg": "Auch als SVG-Datei speichern",
  "vectorize.make": "Vektorisieren",
  "vectorize.nothing":
    "Nichts im Bild ist dunkel genug zum Vektorisieren; versuch einen höheren Wert.",
  "vectorize.refusedThreshold": "Der Wert liegt zwischen 1 und 254.",
  "vectorize.refusedSpeck": "Krümel sind 0 bis {most} mm² groß.",
  "vectorize.of": "Vektor von {name}",
  "vectorize.layerEngrave": "Vektorgravur",
  "vectorize.layerCut": "Schneiden",
  "vectorize.layerScore": "Linien",
  "vectorize.ask":
    "Bereite das Bild {name} {how} mit dem Bildmodell vor und vektorisiere es dann für den Laser mit vectorize_picture: {options}.",
  "vectorize.howLineArt": "als saubere schwarze Strichzeichnung auf Weiß",
  "vectorize.howSilhouette": "als massive schwarze Silhouette auf Weiß",
  "inspector.crop": "Zuschneiden",
  "inspector.removeBackground": "Hintergrund entfernen",
  "inspector.removeBackgroundNothing":
    "Vom Bild wurde nichts freigestellt: Es ließ sich nicht lesen, oder ISNet hat kein Motiv darin gefunden.",
  "inspector.tracedOf": "{name} nachgezeichnet",
  "inspector.traceNothing": "Nichts im Bild ist dunkel genug zum Nachzeichnen.",
  "inspector.traceColors": "In Farben nachzeichnen",
  "inspector.traceColorsNothing":
    "Im Bild ist nichts außer weißem Papier zum Nachzeichnen.",
  "field.offset": "Abstand",
  "menu.selectAll": "Alles auswählen",
  "menu.selectSameColor": "Gleiche Farben auswählen",
  "menu.selectSameProcess": "Gleichen Prozess auswählen",
  "menu.zoomFit": "Arbeitsfläche einpassen",
  "menu.zoomSelection": "Auf Auswahl zoomen",
  "menu.zoomActual": "Originalgröße",
  "menu.grid": "Raster einblenden",
  "menu.photoView": "Foto/Scan einblenden",
  "menu.foundView": "Materialerkennung einblenden",
  "menu.removePhoto": "Foto/Scan entfernen",
  "menu.snap": "Am Raster ausrichten",
  "menu.clearGuides": "Hilfslinien entfernen",
  "menu.outlineView": "Pfadansicht",
  "menu.materialView": "Materialvorschau",
  "menu.liveView": "Livebild des X1",
  "menu.savePreview": "Materialvorschau speichern …",
  "menu.keepHolders": "Halter freihalten",
  "menu.outlinePiece": "Umriss als Pfad",
  "menu.outlinePieces": "Alle Umrisse als Pfade",
  "status.look": "Materialvorschau",
  "look.file": "{name} – Vorschau",
  "file.new": "Neu",
  "file.open": "Öffnen …",
  "file.sample": "Beispielprojekt öffnen",
  "file.openRecent": "Zuletzt geöffnet",
  "file.noRecent": "Keine zuletzt geöffneten Projekte",
  "file.clearRecent": "Liste leeren",
  "file.save": "Speichern",
  "file.saveAs": "Speichern unter …",
  "file.earlier": "Frühere Versionen",
  "file.noEarlier": "Keine früheren Versionen",
  "file.openEarlier": "Frühere Version öffnen",
  "file.earlierKept":
    "Promptline hat die Version vom {when} aufgehoben. Sie öffnet sich ohne Datei, damit du sie speicherst, wo du willst.",
  "file.file": "Ablage",
  "file.edit": "Bearbeiten",
  "file.view": "Darstellung",
  "file.settings": "Einstellungen …",
  "file.shortcuts": "Tastenkürzel",
  "file.quit": "Beenden",
  "file.kind": "Promptline-Projekt",
  "file.openKind":
    "Promptline-, xTool-Studio- und xTool-Creative-Space-Projekte",
  "file.unsaved": "Möchtest du die Änderungen an „{name}“ speichern?",
  "file.lost": "Deine Änderungen gehen verloren, wenn du sie nicht speicherst.",
  "file.changedOutside":
    "„{name}“ wurde anderswo geändert, seit du es hier geöffnet oder gespeichert hast.",
  "file.changedOutsideDetail":
    "Ein anderer Computer, ein anderes Programm oder ein anderer Tab hat die Datei geschrieben, etwa über einen synchronisierten Ordner. Speicherst du darüber, gehen diese Änderungen verloren.",
  "file.saveOver": "Überschreiben",
  "file.saveButton": "Speichern",
  "file.dontSave": "Nicht speichern",
  "file.recoverTitle": "Nicht gespeicherte Änderungen wiederherstellen?",
  "file.recoverDetail":
    "Promptline wurde mit nicht gespeicherten Änderungen beendet. Es hat eine Kopie behalten, die es ohne Datei öffnet, damit du sie speicherst, wo du willst.",
  "file.restore": "Wiederherstellen",
  "file.dontRestore": "Verwerfen",
  "file.notRestored": "Nicht alle Änderungen ließen sich wiederherstellen.",
  "file.notRestoredDetail":
    "Promptline hat die Kopie, die es nicht ganz lesen konnte, als {file} behalten.",
  "file.putAside": "Promptline konnte einige seiner eigenen Daten nicht lesen.",
  "file.putAsideDetail":
    "Es startet ohne das, was in diesen Dateien stand, und hat sie in seinen Daten unter den Namen {files} behalten.",
  "file.cancel": "Abbrechen",
  "file.ok": "OK",
  "leave.work": "Promptline arbeitet noch. Anhalten und schließen?",
  "leave.agent":
    "Der Agent arbeitet an deiner Nachricht. Was er bis jetzt gezeichnet hat, bleibt im Projekt.",
  "leave.pictures":
    "Es entstehen noch Bilder. Was beim Anbieter schon angefragt ist, kann er trotzdem berechnen.",
  "leave.device":
    "Ein Gerät bewegt gerade für Promptline seinen Kopf. Es bringt das zu Ende und fährt den Kopf erst zurück, was ein bis zwei Minuten dauern kann.",
  "leave.closing": "Promptline schließt gleich",
  "leave.closingWhy": "Das Gerät fährt erst seinen Kopf zurück.",
  "leave.stop": "Anhalten und schließen",
  "file.notSaved": "„{file}“ konnte nicht gespeichert werden.",
  "file.notOpened": "„{file}“ konnte nicht geöffnet werden.",
  "file.broken":
    "Die Datei ist beschädigt oder unvollständig, etwa nach einer abgebrochenen Kopie. Versuche es mit einer anderen Kopie.",
  "file.openRest": "Öffnen, was übrig ist",
  "file.rest": "{count} von {all} Objekten lassen sich noch lesen.",
  "file.restAll": "Alle Objekte lassen sich noch lesen: {count}.",
  "file.restGone": "Verloren: {names}.",
  "file.restParts": "Außerdem verloren: {parts}.",
  "file.restHow":
    "Sie öffnen sich als neue Zeichnung, und die Datei bleibt, wie sie ist.",
  "file.restTitle": "{name} (gerettet)",
  "file.rescuedLayer": "Gerettet",
  "file.lost.layers": "Einstellungen von Ebenen",
  "file.lost.relations": "Bindungen zwischen Objekten, etwa ihre Formeln",
  "file.lost.groups": "Gruppen",
  "file.lost.parameters": "Parameter",
  "file.lost.fonts": "Schriften",
  "file.lost.bed": "das Foto vom Bett",
  "file.lost.assembly": "wie die Teile in 3D zusammengehören",
  "file.lost.artboard": "die Größe der Arbeitsfläche",
  "file.lost.chat": "der Chat",
  "file.noProject": "Sie ist kein Promptline-Projekt.",
  "file.newer":
    "Ein neueres Promptline hat sie gespeichert. Aktualisiere Promptline auf diesem Computer, um sie zu öffnen.",
  "file.tooLarge": "Sie hat {size} MB, und Promptline liest bis zu {most} MB.",
  "file.leftBehind": "„{file}“ ist offen, aber nicht alles kam herein.",
  "file.leftNewer":
    "Promptline {version} hat die Datei gespeichert. Es ist neuer als das auf diesem Computer und kennt mehr. Aktualisiere Promptline hier, bevor du weitermachst.",
  "file.leftDamaged":
    "Teile der Datei sind beschädigt, etwa nach einer abgebrochenen Kopie: Sieh die Zeichnung durch, bevor du sie herstellst.",
  "file.leftChat": "Ihr Chat ließ sich nicht lesen.",
  "file.leftSave":
    "„Speichern“ nähme das, was fehlt, endgültig aus der Datei. „Speichern unter …“ lässt die Datei, wie sie ist.",
  "disk.full":
    "Der Datenträger ist voll. Schaffe Platz oder wähle einen anderen Ort.",
  "disk.refused":
    "Das System lässt Promptline nicht an die Datei. Vielleicht hat ein anderes Programm sie offen, oder ihr Ordner ist geschützt.",
  "disk.readOnly":
    "Der Datenträger lässt sich nur lesen. Wähle einen anderen Ort.",
  "disk.gone":
    "Die Datei oder ihr Ordner ist nicht da, oder ihr Datenträger ist nicht verbunden.",
  "disk.longName": "Der Name ist zu lang für das System. Wähle einen kürzeren.",
  "file.export": "Exportieren …",
  "xtool.open": "In xTool Studio öffnen",
  "xtool.save": "xTool-Dateien speichern …",
  "chat.view": "Ansicht {number}: {title}",
  "chat.tempo": "Tempo",
  "chat.tempoFactor": "{factor}×",
  "chat.play": "Abspielen",
  "chat.pause": "Anhalten",
  "model3d.open": "In 3D drehen",
  "model3d.menu": "Modell in 3D drehen",
  "model3d.title": "3D-Modell",
  "model3d.apart": "Auseinander",
  "model3d.reset": "Ansicht zurücksetzen",
  "model3d.views": "Ansicht von",
  "model3d.view.front": "Vorn",
  "model3d.view.side": "Seite",
  "model3d.view.back": "Hinten",
  "model3d.view.top": "Oben",
  "model3d.assemble": "An ihren Verbindungen zusammensetzen",
  "assemble.look": "Setzt in 3D zusammen",
  "assemble.changed": "Nicht zusammengesetzt",
  "assemble.changedDetail":
    "Die Zeichnung hat sich geändert, während ihre Teile zusammengesetzt wurden: Setz sie noch einmal zusammen.",
  "assemble.none": "Nichts zum Zusammensetzen",
  "assemble.noneDetail":
    "Promptline setzt Teile an ihren Verbindungen zusammen: die Platten einer Box mit Fingerzinken, ein Scharnier, Riegel oder Schloss daneben und Platten, deren Schlitze und Zapfen so breit sind, wie das Material dick ist.",
  "model3d.close": "Schließen",
  "model3d.hint":
    "Ziehen oder die Pfeiltasten drehen · das Rad, + und − zoomen · rechts ziehen verschiebt",
  "model3d.hintTouch": "Ein Finger dreht · zwei Finger zoomen und verschieben",
  "model3d.empty":
    "Noch nichts zu zeigen: Der Laser schneidet kein Teil aus dem Entwurf.",
  "model3d.flat":
    "Noch nicht zusammengebaut: Die Teile liegen flach wie auf ihren Platten.",
  "model3d.thickness":
    "Das Material sagt seine Dicke nicht: {mm} mm dick gezeigt.",
  "model3d.loading": "3D-Modell wird geladen …",
  "model3d.failed": "Die 3D-Ansicht startet nicht: {reason}",
  "model3d.noWebgl": "Dieses System gibt ihr kein WebGL zum Zeichnen.",
  "crystal.menu": "Kristall in 3D zeigen",
  "crystal.title": "Kristall",
  "crystal.loading": "Punkte werden berechnet …",
  "crystal.failed": "Der Kristall lässt sich nicht zeigen: {reason}",
  "crystal.none":
    "Die Arbeitsfläche ist noch kein Kristall: Wähle im Inspektor die Maschine „xTool X1 · Kristall-Innengravur“ oder nenne dem Chat die Maße deines Kristalls.",
  "crystal.block": "Kristall {width} × {height} × {depth} mm",
  "crystal.content": "Gravur {width} × {height} × {depth} mm",
  "crystal.empty": "noch erzeugt nichts Punkte",
  "crystal.points": "{count} Punkte",
  "crystal.shown": "{count} Punkte, davon {shown} gezeigt",
  "crystal.outside":
    "Bis zu {count} {count:Punkt lag|Punkte lagen} zu nah an einer Fläche des Glases und {count:bleibt|bleiben} weg.",
  "crystal.full":
    "Mehr Punkte, als xTool Studio in einer Datei nimmt: Erhöhe im Inspektor den Punktabstand.",
  "crystal.thick":
    "Dicker als 50 mm: Der X1 graviert ihn nur innerhalb von 60 mm vom rechten Rand seines Betts.",
  "crystal.hint":
    "Ziehen dreht ihn frei, auch über Kopf; mit der rechten Maustaste verschieben, mit dem Mausrad zoomen, Doppelklick oder eine Ansicht stellt zurück, die Pfeiltasten drehen um 15°.",
  "crystal.view.angle": "Schräg",
  "crystal.view.front": "Vorne",
  "crystal.view.side": "Seite",
  "crystal.view.top": "Oben",
  "crystal.view.back": "Hinten",
  "crystal.export": "Für xTool Studio exportieren …",
  "crystal.exported":
    "{name} gespeichert. Importiere die Datei in xTool Studio mit „Größe beibehalten“.",
  "inspector.crystal": "Kristall",
  "refused.crystal":
    "Das passt nicht zum Kristall: Tiefe von 5 bis 300 mm, Rand von 0,5 bis 20 mm und unter der Hälfte jeder Seite, Punktabstand von 0,02 bis 1 mm und Ebenenabstand von 0,02 bis 2 mm.",
  "refused.crystalLook": "Gib eine Zahl von {least} bis {most} ein.",
  "field.crystalDepth": "Tiefe",
  "inspector.crystalShape": "Form",
  "inspector.crystalShape.block": "Quader",
  "inspector.crystalShape.heart": "Herz",
  "field.crystalMargin": "Rand",
  "field.crystalPitch": "Punktabstand",
  "field.crystalLayer": "Ebenenabstand",
  "inspector.crystalShow": "In 3D zeigen",
  "inspector.crystalModel3d": "3D-Modell erstellen",
  "inspector.inCrystal": "Im Kristall",
  "inspector.crystalForm": "Form",
  "inspector.crystalForm.flat": "Flach",
  "inspector.crystalForm.extrude": "Extrudiert",
  "inspector.crystalForm.relief": "Relief",
  "inspector.crystalForm.solid": "Körper",
  "field.crystalZ": "Tiefe der Mitte",
  "field.crystalReach": "Dicke",
  "inspector.crystalFill": "Füllung",
  "inspector.crystalFill.shell": "Oberfläche",
  "inspector.crystalFill.volume": "Volumen",
  "field.crystalDensity": "Dichte",
  "field.crystalLayers": "Ebenen",
  "field.partThickness": "Dicke in 3D",
  "field.partThickness.material": "Wie Material",
  "field.partThickness.several": "Verschieden",
  "refused.partThickness":
    "Ein Teil ist mehr als 0 und höchstens {most} mm dick. Leer ist es so dick wie das Material.",
  "inspector.crystalInvert": "Umkehren",
  "setup.machine.x1-crystal": "Laser, innen im Kristall",
  "machine.x1-crystal": "xTool X1 · Kristall-Innengravur",
  // The X1 round a cup, on its rotary attachment RA3.
  "setup.machine.x1-rotary": "Laser, rund um einen Becher",
  "machine.x1-rotary": "xTool X1 · Drehaufsatz",
  "inspector.rotary": "Drehaufsatz RA3",
  "inspector.cupNarrowerRolled": " · am schmalen Ende {narrow} % schmaler",
  "inspector.cupHint":
    "Die Arbeitsfläche ist die abgewickelte Oberfläche des Bechers, ihre Mitte liegt vorn. Links und rechts treffen sich hinten oder am Griff: Ein Motiv rund um den Becher endet an beiden Kanten gleich.",
  "inspector.rotaryUntried":
    "Noch hat kein X1 aus Promptline um einen Becher graviert: Prüfe in xTool Studio, wo das Motiv liegt und wie herum, und probier es zuerst an einem Becher, der misslingen darf",
  "inspector.grip.outside": "Backen außen",
  "inspector.grip.inside": "Backen innen",
  "inspector.grip.rollers": "Rollen",
  "inspector.motorEnd.top": "Oben am Motor",
  "inspector.motorEnd.bottom": "Unten am Motor",
  "hint.grip.outside":
    "Die Backen des Spannfutters greifen das Objekt von außen: 5 bis 95 mm Durchmesser, mit ihren Verlängerungen bis 130 mm",
  "hint.grip.inside":
    "Die Backen des Spannfutters greifen das Objekt von innen, etwa einen Ring oder einen offenen Becher",
  "hint.grip.rollers":
    "Das Objekt liegt auf den Rollen: gerade, 5 bis 100 mm Durchmesser, für Flächen und Bilder. Das CO₂-Modul arbeitet dort nicht, deshalb graviert die Diode, wenn eine Ebene kein anderes nennt",
  "hint.motorEnd.top":
    "Der obere Rand der Arbeitsfläche liegt am Motor, in xTool Studio links, wie xTool einen Becher zeigt: Bei einem konischen Becher gehört das weite Ende dorthin",
  "hint.motorEnd.bottom":
    "Der untere Rand der Arbeitsfläche liegt am Motor, in xTool Studio links, etwa bei einer Flasche, die am Boden gespannt ist",
  "layers.offRollers": "{module} (nicht auf den Rollen)",
  "laser.roundCup":
    "Die Arbeitsfläche ist die abgewickelte Oberfläche eines Bechers, darunter passt kein Foto des Betts. xTool Studio vermisst den Becher auf dem RA3 selbst.",
  "check.rotary-co2":
    "Die Ebene „{layer}“ läuft mit dem CO₂-Modul, das auf den Rollen des RA3 nicht arbeitet: Wähle ein anderes Modul für sie oder spann den Becher ins Spannfutter.",
  "check.rotary-size":
    "Ein Ende des Bechers hat {size} mm Durchmesser, das hält der RA3 dort nicht: Seine Backen greifen von außen 5 bis 130 mm, seine Rollen tragen 5 bis 100 mm.",
  "check.rotary-taper":
    "Der Becher ist konisch, die Rollen des RA3 tragen aber nur gerade: Spann ihn ins Spannfutter, dort vermisst ihn xTool Studio der Länge nach.",
  "check.rotary-line":
    "{count} {count:Linie läuft|Linien laufen} um einen Becher auf den Rollen: Für Linien rät xTool Studio zum Spannfutter, für Flächen und Bilder zu den Rollen.",
  "check.wrap-gap":
    "Das Bild rund um den Becher ist {size} mm schmaler als der Umfang, zwischen seinen Enden bleibt eine Lücke: Mach es so breit wie die Arbeitsfläche.",
  "check.wrap-overlap":
    "Das Bild rund um den Becher ist {size} mm breiter als der Umfang, seine Enden treffen sich nicht: Mach es so breit wie die Arbeitsfläche.",
  "model3d.product": "Produktbild …",
  "model3d.productTitle": "Produktbild",
  "model3d.productHint":
    "Von dort, wo du gerade hinschaust, in Farbe und Maserung des Materials, für Shop oder Instagram.",
  "model3d.productMotion": "Zeigt",
  "model3d.productStill": "Bild",
  "model3d.productTurntable": "Drehteller als GIF",
  "model3d.productTurntableVideo": "Drehteller als Video",
  "model3d.productAssembly": "Zusammenbau als GIF",
  "model3d.productAssemblyVideo": "Zusammenbau als Video",
  "model3d.productBackground": "Hintergrund",
  "model3d.productWhite": "Weiß",
  "model3d.productGrey": "Hellgrau",
  "model3d.productClear": "Transparent (PNG)",
  "model3d.productShape": "Format",
  "model3d.productSquare": "Quadrat 1:1",
  "model3d.productPortrait": "Hochformat 4:5",
  "model3d.productLandscape": "Querformat 3:2",
  "model3d.productStory": "Story 9:16",
  "model3d.productMake": "Erstellen",
  "model3d.productMaking": "Wird gezeichnet …",
  "model3d.productMade": "{name} liegt im Chat zum Herunterladen bereit.",
  "model3d.productGaps":
    "Das Teil ist noch nicht vollständig: {gaps} Setze es oben an seinen Verbindungen zusammen oder bitte den Chat darum.",
  "solidcraft.menu": "In SolidCraft bauen (3D)",
  "solidcraft.missing": "SolidCraft ist nicht installiert",
  "solidcraft.missingDetail":
    "Promptline baut die Zeichnung in SolidCraft, dem offenen CAD-Programm, in 3D. Installiere SolidCraft und wähle dann noch einmal „In SolidCraft bauen (3D)“.",
  "solidcraft.failed": "SolidCraft hat die Zeichnung nicht gebaut",
  "solidcraft.noThickness":
    "Promptline weiß nicht, wie dick das Material ist. Wähle das Material der Zeichnung in der Symbolleiste und dann noch einmal „In SolidCraft bauen (3D)“.",
  "solidcraft.nothingCut":
    "Nichts wird ausgeschnitten. Ein Teil zum Bauen ist ein geschlossener Umriss auf einer sichtbaren Ebene, die schneidet.",
  "solidcraft.notStarted":
    "SolidCraft hat sein Fenster nicht innerhalb von {seconds} Sekunden geöffnet. Starte es selbst und wähle dann noch einmal „In SolidCraft bauen (3D)“.",
  "solidcraft.closed":
    "SolidCraft wurde beim Bauen geschlossen oder antwortete nicht mehr. Wähle noch einmal „In SolidCraft bauen (3D)“.",
  "solidcraft.refused":
    "SolidCraft hat {parts} Teile gebaut, diese aber nicht: {names}.",
  "solidcraft.checked": "Das 3D-Modell weicht von den Platten ab",
  "solidcraft.built": "{count} {count:Teil|Teile} in SolidCraft gebaut.",
  "solidcraft.builtOne": "1 Teil in SolidCraft gebaut.",
  "solidcraft.incremental": "{rebuilt}, {kept}.",
  "solidcraft.rebuilt": "{count} {count:Teil|Teile} neu gebaut",
  "solidcraft.rebuiltOne": "1 Teil neu gebaut",
  "solidcraft.kept": "{count} unverändert übernommen",
  "solidcraft.keptOne": "1 unverändert übernommen",
  "solidcraft.spared":
    "{spared} bleibt, wie es ist, da du es geändert haben könntest: Dieses Modell liegt in {file}.",
  "solidcraft.problem.body-missing":
    "{part}: SolidCraft hat dieses Teil nicht gebaut.",
  "solidcraft.problem.body-volume":
    "{part}: Das Volumen ist {actual} mm³, laut Platte {expected} mm³.",
  "solidcraft.problem.body-place":
    "{part}: Das Teil liegt nicht dort, wo es platziert wurde.",
  "solidcraft.problem.body-shape":
    "{part}: Die Kontur ist gegenüber der Platte gespiegelt oder gedreht.",
  "solidcraft.problem.picture-missing": "{part}: Das Bild {picture} fehlt.",
  "solidcraft.problem.picture-type":
    "{part}: SolidCraft nimmt nur PNG- und JPEG-Bilder, {picture} nicht.",
  "solidcraft.problem.picture-place":
    "{part}: Das Bild {picture} liegt nicht dort, wo es auf der Platte liegt.",
  "solidcraft.problem.picture-side":
    "{part}: Das Bild {picture} liegt auf der falschen Fläche.",
  "solidcraft.problem.picture-size":
    "{part}: Das Bild {picture} hat eine andere Größe als auf der Platte.",
  "solidcraft.problem.picture-turned":
    "{part}: Das Bild {picture} ist gegenüber der Platte um {degrees}° gedreht oder gespiegelt.",
  "solidcraft.problem.loose-marks":
    "Platte {plate}: {count} {count:Gravur liegt|Gravuren liegen} auf keinem gebauten Teil, etwa auf einer Rückseite, die noch keinem Teil zugeordnet ist.",
  "solidcraft.problem.loose-back":
    "Platte {plate}: {count} {count:Gravur liegt auf keinem gebauten Teil. Wie der Name der Platte sagt, ist sie|Gravuren liegen auf keinem gebauten Teil. Wie der Name der Platte sagt, sind sie} die Rückseite von „{part}“ ({id}), auf Platte {plate} bei x {x} und y {y}: Dem Teil zugeordnet, zeigt das Modell sie.",
  "solidcraft.problem.parts-missing":
    "{count} {count:Teil|Teile} der Platte „{plateName}“ {count:wird gelasert, fehlt aber|werden gelasert, fehlen aber} im Modell ({parts}). {count:Es gehört an seinen Platz, etwa dort, wo es angeklebt wird, außer es gehört nicht zum Bau, wie ein Ersatzteil|Sie gehören an ihren Platz, etwa dort, wo sie angeklebt werden, außer sie gehören nicht zum Bau, wie Ersatzteile}.",
  "solidcraft.problem.layer-hidden":
    "Die Ebene „{layer}“ ist ausgeblendet: {count:Ihr|Ihre} {count} {count:Objekt auf den Platten fehlt|Objekte auf den Platten fehlen} im Modell, genauso wie beim Lasern.",
  "solidcraft.problem.side-in":
    "{part}: Die gravierte Seite zeigt nach innen, laut Platte „{plateName}“ gehört sie nach außen.",
  "solidcraft.problem.side-out":
    "{part}: Die gravierte Seite zeigt nach außen, laut Platte „{plateName}“ gehört sie nach innen.",
  "solidcraft.problem.side-odd":
    "{part}: Seine Gravur zeigt in die andere Richtung als die der übrigen Teile: Es ist vermutlich gespiegelt eingebaut.",
  "solidcraft.problem.overlap":
    "{a} und {b} überschneiden sich um {volume} mm³.",
  "solidcraft.problem.fit-empty":
    "{part}: {length} mm seiner Schlitze bleiben leer, kein Zinken greift hinein: Das Teil ist verdreht, gespiegelt, falsch herum oder am falschen Platz.",
  "solidcraft.problem.fit-inside":
    "{part}: {length} mm seiner Zinken und Kanten stecken in {into}.",
  "solidcraft.problem.below-floor":
    "{part}: Das Teil ragt {length} mm unter den Boden.",
  "solidcraft.problem.floating": "{part}: Das Teil berührt kein anderes.",
  "solidcraft.problem.pin-tight":
    "{pin} ist größer als sein Loch oder Schlitz in {part}: Es ragt {length} mm ins Material darum. Mach das Loch oder den Schlitz so groß wie {pin}.",
  "solidcraft.problem.pin-loose":
    "{pin} füllt nur {share} % seines Lochs in {part}: Es dreht sich lose oder greift nicht. Gib dem Loch die Form und die Größe von {pin}.",
  "solidcraft.problem.mark-upside-down":
    "{part}: Gravuren stehen auf dem Kopf ({marks}): Die Wand ist verkehrt herum eingebaut.",
  "solidcraft.problem.mark-sideways":
    "{part}: Gravuren liegen quer ({marks}): Die Wand ist um 90° verdreht.",
  "solidcraft.problem.joint-left":
    "Das Gelenk {joint} fehlt: Seine Teile sind nicht beide platziert.",
  "solidcraft.problem.turns-free":
    "{part} dreht sich im runden Loch von {base}, aber kein Gelenk lässt es drehen: Gib ihm ein Drehgelenk entlang der Achse des Lochs, oder klebe es auf {base}, wo es fest sitzt.",
  "solidcraft.problem.slides-free":
    "{part} gleitet {length} mm im Schlitz von {base}, aber kein Gelenk lässt es gleiten: Gib ihm ein Schiebegelenk entlang des Schlitzes, oder klebe es auf {base}, wo es fest sitzt.",
  "solidcraft.problem.joint-short":
    "Das Gelenk {joint} bewegt {part} nur {range} von den {length}, die das Loch von {base} hergibt: Stell min und max auf den ganzen Weg.",
  "solidcraft.problem.joint-failed":
    "SolidCraft hat das Gelenk {joint} nicht angelegt: {why}",
  "solidcraft.problem.joint-blocked":
    "Das Gelenk {joint} bewegt sich nur bis {reached} statt bis {wanted}: Dann stößt es an {by}.",
  "solidcraft.problem.joint-unchecked":
    "Das Gelenk {joint} ließ sich nur bis {reached} prüfen: Für den Rest brauchte SolidCraft zu lange.",
  "laser.open": "xTool-Geräte",
  "laser.menu": "xTool-Geräte …",
  "laser.title": "xTool-Geräte",
  "laser.devices": "Geräte",
  "laser.deviceNamed": "xTool {device}",
  "laser.area": "{width} × {height} mm",
  "laser.notPaired": "Nicht gekoppelt",
  "laser.inUse": "Die Zeichnung ist für dieses Gerät eingerichtet",
  "laser.forgetDevice": "Kopplung des {device} entfernen",
  "laser.addDevice": "Gerät koppeln",
  "laser.addHint":
    "Promptline sucht einen X1 oder C1 in deinem Netzwerk. Kopple ihn und drücke dann die Taste daran.",
  "laser.addressHintAny":
    "Wo die Suche nichts findet: die Adresse, die das Gerät in seinen Einstellungen zeigt",
  "laser.noneFoundAny":
    "Kein X1 und kein C1 gefunden. Ist das Gerät an und im selben Netzwerk? Oder gib seine IP-Adresse ein.",
  "laser.allPaired":
    "Alle gefundenen Geräte sind schon gekoppelt. Ist das andere an und im selben Netzwerk? Oder gib seine IP-Adresse ein.",
  "laser.back": "Zurück",
  "laser.c1Unpaired":
    "Kopple deinen C1, um seine Matte zu scannen oder seinen letzten Scan zu holen: Der Chat platziert deine Teile dann auf dem Material darauf.",
  "laser.o1Unpaired":
    "Kopple deinen O1 über seine Taste, dann liest Promptline, welche Platte darin liegt, und scannt sie mit „Scan starten“. „Letzten Scan holen“ nimmt den neuesten Scan seiner Platte, aus xTool Studio oder Promptline, gekoppelt oder nicht.",
  "laser.o1Scan": "Letzten Scan holen",
  "laser.tipO1Scan":
    "Den letzten Scan der Platte holen, aus xTool Studio oder von Promptline",
  "laser.o1ScanHint":
    "Promptline nimmt den letzten Scan der Platte, den von xTool Studio oder den eigenen, je nachdem, welcher neuer ist. Die Arbeitsfläche wird zu dieser Platte, und der Chat platziert deine Drucke auf dem Material darauf. Gedruckt wird in xTool Studio.",
  "laser.tipStartO1": "Die Platte im O1 jetzt scannen",
  "laser.startO1Hint":
    "Der O1 scannt die eingelegte Platte wie in xTool Studio: Er fährt in die Ausgangsposition, misst, wie hoch die Platte steht, und fährt mit dem Scanner darüber, etwa 1 Minute bei der kleinen und 2 bei der großen Platte. Vorher fragt ein Fenster nach. Der Scan liegt dann unter der Zeichnung, die Arbeitsfläche wird zur Platte, und der Chat platziert deine Drucke auf dem Material darauf. Gedruckt wird nichts.",
  "laser.o1Board": "Eingelegte Platte übernehmen",
  "laser.tipO1Board":
    "Lesen, welche Platte im O1 liegt, und die Arbeitsfläche zu dieser Platte machen",
  "laser.o1BoardHint":
    "Der O1 sagt, welche Platte in ihm liegt, die große oder die kleine; Promptline liest das nur, und nichts bewegt sich.",
  "laser.o1Boarding": "Lese die Platte …",
  "laser.o1BoardDone":
    "Im O1 liegt die {board}: Die Arbeitsfläche ist jetzt diese Platte.",
  "laser.o1BoardNone":
    "Der O1 meldet keine Platte, die Promptline kennt, etwa die für Textilien: Wähle die Platte im Inspektor.",
  "laser.boardLarge": "große Platte",
  "laser.boardSmall": "kleine Platte",
  "laser.boardLargeOf": "großen Platte",
  "laser.boardSmallOf": "kleinen Platte",
  "laser.boardScanned":
    "Der Scan der {board} liegt unter der Zeichnung, {width} × {height} mm. {count} {count:Materialstück|Materialstücke} gefunden: {area} cm² zum Bedrucken.",
  "laser.boardScannedNone":
    "Der Scan der {board} liegt unter der Zeichnung, {width} × {height} mm. Kein Material gefunden: Sag dem Chat, wo es liegt.",
  "laser.problemNoBoardScan":
    "Es gibt noch keinen Scan der Platte des O1: Starte einen mit „Scan starten“ oder scanne die Platte in xTool Studio.",
  "laser.scanHint":
    "Promptline holt den letzten Scan, den der C1 hat, egal ob „Scan starten“, der C1 selbst oder xTool Studio ihn gemacht hat.",
  "laser.tipStartC1": "Die eingelegte Matte im C1 jetzt scannen",
  "laser.startC1Hint":
    "Der C1 zieht die eingelegte Matte durch seinen Scanner, wie die Scan-Taste in xTool Studio. Vorher fragt ein Fenster nach. Der Scan liegt dann unter der Zeichnung, und der Chat platziert Teile auf dem Material darauf. Geschnitten wird nichts.",
  "laser.scan": "Letzten Scan holen",
  "laser.scanning": "Hole den Scan …",
  "laser.scanned":
    "Der Scan der Matte liegt unter der Zeichnung, {width} × {height} mm. {count} {count:Materialstück|Materialstücke} gefunden: {area} cm² zum Platzieren.",
  "laser.scannedNone":
    "Der Scan der Matte liegt unter der Zeichnung, {width} × {height} mm. Kein Material gefunden: Sag dem Chat, wo es liegt.",
  "laser.freeHint":
    "Von einem schon benutzten Bogen nur, was noch frei ist: 3 mm entfernt von seinen Rändern, den Löchern früherer Schnitte und allem, was darauf gedruckt oder geschnitten ist. Das Verschachteln füllt dann diese Fläche.",
  "laser.free": "Freie Fläche finden",
  "laser.freeing": "Suche die freie Fläche …",
  "laser.freed":
    "{area} cm² des Bogens sind frei, in {count} {count:Fläche|Flächen}: „Auf der Arbeitsfläche verschachteln“ füllt sie.",
  "laser.freedNone":
    "Auf dem Bogen ist ohne den Abstand keine freie Fläche mehr: Die Zone bleibt, wie sie war.",
  "laser.cutHint":
    "Auf Papier gedruckte Formen: Scanne den Bogen am C1, dann holt dies den Scan und zieht um jede Form eine Schnittlinie mit 1,5 mm Abstand, in einem Schritt.",
  "laser.cut": "Druck ausschneiden",
  "laser.cutPrint": "Druck ausschneiden",
  "laser.tipCutPrint":
    "Um jede gedruckte Form auf dem Material im Foto eine Schnittlinie ziehen",
  "laser.cutPrintHint":
    "Zuvor bedrucktes Material, etwa vom O1: Leg es aufs Bett und mach ein Foto oder ein Detailfoto, dann zieht dies um jede gedruckte Form eine Schnittlinie mit 1,5 mm Abstand, dort, wo das Foto sie zeigt, in einem Schritt, auch um Druck am Rand des Materials. Ein Loch und ein Halter, der heller als das Material ist, sind kein Druck. Weißer Druck: Hak „Auch weißen Druck“ an und nimm vorher die Magnete ab, die das Foto nicht davon unterscheidet. Schon gelasertes Material: Hak „Brandspuren auslassen“ an, dann bleiben schwarze und braune Flecken ungeschnitten, auch schwarzer Druck.",
  "laser.cuttingPrint": "Suche den Druck auf dem Foto …",
  "laser.cutPrintDone":
    "{count} {count:Schnittlinie|Schnittlinien} um den Druck, auf der Ebene, die schneidet. Lass das Material so auf dem Bett, wie es fotografiert wurde.",
  "laser.cutPrintNone":
    "Nichts auf dem Foto ist deutlich dunkler oder bunter als das Material gedruckt.",
  "laser.problemNoPhoto":
    "Unter der Zeichnung liegt kein Foto vom Bett des X1: Mach zuerst ein Foto oder ein Detailfoto.",
  "laser.printLight": "Auch weißen Druck",
  "laser.printBurns": "Brandspuren auslassen",
  "laser.o1Cut": "Druck ausschneiden",
  "laser.tipO1Cut":
    "Den letzten Scan der Platte holen und um jede gedruckte Form eine Schnittlinie ziehen",
  "laser.o1CutHint":
    "Was der O1 gedruckt hat: Scanne die Platte mit „Scan starten“ oder in xTool Studio, dann holt dies den letzten Scan und zieht um jede gedruckte Form eine Schnittlinie mit 1,5 mm Abstand, in einem Schritt. Der O1 schneidet nichts: Ein Laser oder der C1 schneidet die Linien.",
  "laser.o1CutDone":
    "{count} {count:Schnittlinie|Schnittlinien} um den Druck, auf der Ebene, die schneidet, dort, wo der Scan ihn auf der Platte zeigt.",
  // Die Serien auf der Platte des O1: Rohlinge, Teile, die der X1 schnitt, und Schablonen.
  "laser.o1Blanks": "Auf Rohlinge setzen",
  "laser.tipO1Blanks":
    "Letzten Scan holen und das Design auf jeden Rohling auf der Platte setzen",
  "laser.o1BlanksHint":
    "Leg Rohlinge wie Schlüsselanhänger oder Untersetzer lose und mit Abstand auf die Platte und scanne sie. Das holt den letzten Scan und setzt das gewählte Design auf jeden Rohling, gedreht, wie er liegt, und kleiner, wo es nicht passt, nie größer. Liegt das Design schon auf einem Rohling, kommt es auf jeden Rohling derselben Form genauso. Für die nächste Runde leg neue Rohlinge auf, scanne sie und klick noch einmal: Die Drucke der letzten Runde verschwinden, und das Design liegt auf den neuen Rohlingen wie auf den alten. Gedruckt wird in xTool Studio.",
  "laser.o1Blanking": "Hole den Scan und suche die Rohlinge …",
  "laser.o1BlanksDone":
    "Das Design liegt auf {count} {count:Rohling|Rohlingen}, auf Platte {plate}.",
  "laser.o1BlanksSmaller": "{count} davon kleiner, damit es passt.",
  "laser.o1RoundGone": "Die Drucke der letzten Runde sind weg.",
  "laser.o1RoundStays":
    "{count} {count:Objekt|Objekte} der letzten Runde, {count:das|die} du geändert hast, {count:bleibt und wird|bleiben und werden} noch einmal gedruckt: Lösch {count:es, wenn es|sie, wenn sie} schon gedruckt {count:ist|sind}.",
  "laser.o1Parts": "Auf geschnittene Teile drucken",
  "laser.tipO1Parts":
    "Letzten Scan holen und den Druck jedes Teils genau auf dieses Teil legen",
  "laser.o1PartsHint":
    "Der X1 hat die Teile deines Designs geschnitten: Leg sie lose und beliebig gedreht auf die Platte und scanne sie. Das holt den letzten Scan, erkennt jedes Teil an seiner Form und legt seinen Druck genau darauf, ohne Marken. Ein umgedrehtes Teil bekommt keinen Druck: Dreh es um und scanne noch einmal. Gedruckt wird in xTool Studio.",
  "laser.o1Parting": "Hole den Scan und ordne die Teile zu …",
  "laser.o1PartsDone":
    "Drucke liegen auf {printed} von {parts} {parts:Teil|Teilen}, auf Platte {plate}.",
  "laser.o1PartsMissing": "Nicht auf der Platte: Teil {list}.",
  "laser.o1PartsTurned":
    "Umgedreht: Teil {list}. Dreh es um und scanne noch einmal.",
  "laser.o1PartsStrangers":
    "{count} {count:Umriss auf der Platte gehört|Umrisse auf der Platte gehören} zu keinem Teil.",
  "laser.o1Jig": "Schablone erstellen",
  "laser.tipO1Jig":
    "Eine Schablone für den X1 mit einer Aussparung je Rohling erstellen",
  "laser.o1JigHint":
    "Wähle den Umriss eines Rohlings, oder leg einen Rohling auf die Platte und scanne sie. Das erstellt eine Schablone auf einer Platte des X1: eine Aussparung für jeden Rohling, den die Platte fasst, eine Kerbe zum Herausnehmen, die Ecke unten rechts abgeschnitten, und einen L-förmigen Eckanschlag. Schneide beides, leg den Anschlag in die Ecke oben links der Platte und die Schablone daran. Als Vorlage gespeichert, nutzt du sie wieder.",
  "laser.o1Jigging": "Erstelle die Schablone …",
  "laser.o1JigDone":
    "Eine Schablone von {width} × {height} mm mit {count} {count:Aussparung|Aussparungen}, auf Platte {plate}: Schneide sie am X1.",
  "laser.o1JigFill": "In die Schablone drucken",
  "laser.tipO1JigFill": "Das Design in jede Aussparung der Schablone setzen",
  "laser.o1JigFillHint":
    "Leg die Rohlinge in die Schablone und die Schablone auf die Platte, an ihren Eckanschlag oder irgendwohin, wo der Scan sie findet. Das setzt das gewählte Design in jede Aussparung, ein Druckauftrag für alle. Gedruckt wird in xTool Studio.",
  "laser.o1JigFilling": "Setze das Design in die Aussparungen …",
  "laser.o1JigFillStop":
    "Das Design liegt in {count} {count:Aussparung|Aussparungen}, auf Platte {plate}, die Schablone am Eckanschlag.",
  "laser.o1JigFillScan":
    "Das Design liegt in {count} {count:Aussparung|Aussparungen}, auf Platte {plate}, dort, wo der Scan die Schablone fand.",
  "laser.experimentalO1Hint":
    "Noch nicht an einem echten O1 getestet: Prüf die Lage in xTool Studio vor dem Druck und sag Bescheid, ob es klappt.",
  "laser.o1Trace": "Rohling erfassen",
  "laser.tipO1Trace":
    "Auf einen Rohling im Scan klicken: seine Kontur folgt exakt der Kante",
  "laser.o1TraceHint":
    "Jeder Scan findet die Rohlinge von selbst, auch klares Acryl an seiner Kante. Fehlt einer oder sitzt er nicht genau, klick hierauf und dann auf den Rohling im Scan: Seine Kontur folgt exakt der Kante, aus Linien, Bögen und glatten Kurven, als Hilfsobjekt, auf das Bilder und Serien gehen.",
  "laser.o1TraceClick": "Klick auf den Rohling im Scan. Esc beendet ohne.",
  "laser.o1Tracing": "Erfasse den Rohling …",
  "laser.o1TraceDone":
    "Rohling erfasst: {lines} {lines:Linie|Linien}, {arcs} {arcs:Bogen|Bögen} und {curves} {curves:Kurve|Kurven}; seine Kante liegt im Mittel {rms} mm von der Kontur, höchstens {max} mm.",
  "laser.o1TraceUnsure":
    "Die Kante war nicht überall zu sehen: Prüf die Kontur auf dem Scan.",
  "laser.boardUnsure":
    "{count} davon unsicher: „Rohling erfassen“ und ein Klick darauf folgen seiner Kante.",
  "trace.look.title": "Rohlinge erfassen",
  "trace.look.rough": "Grob gefunden: {of}",
  "trace.look.rim": "Kanten folgen: {done} von {of}",
  "trace.look.fitted": "Formen angepasst: {of}",
  "trace.blankName": "Rohling",
  "o1.problemNoBlanks":
    "Der Scan findet keine Rohlinge auf der Platte: Leg sie mit Abstand darauf und scanne noch einmal.",
  "o1.problemNoDesign": "Wähle zuerst das Design.",
  "o1.problemNoParts":
    "Die Zeichnung hat keine Teile, die der X1 schneidet: geschlossene Formen auf einer Ebene, die schneidet.",
  "o1.problemNoPrints":
    "Auf den Teilen liegt kein Druck: Leg auf jedes Teil etwas, das der O1 druckt.",
  "o1.problemNoneFound":
    "Der Scan findet keine Teile auf der Platte: Leg sie darauf und scanne noch einmal.",
  "o1.problemNoJig":
    "Die Zeichnung hat keine Schablone: Erstelle eine mit „Schablone erstellen“, oder füge eine als Vorlage gespeicherte ein.",
  "o1.problemNoBlank":
    "Wähle den Umriss eines Rohlings, oder leg einen Rohling auf die Platte und scanne sie.",
  "o1.problemTooLarge":
    "Der Rohling ist zu groß für eine Schablone auf der Platte des O1.",
  "o1.problemNoPlate":
    "Die Zeichnung fasst keine Platte mehr: Entferne zuerst eine.",
  "o1.problemChanged":
    "Die Zeichnung hat sich geändert, während die Drucke an ihren Platz kamen: Mach es noch einmal.",
  "o1.look.blanks": "Setzt auf die Rohlinge",
  "o1.look.blanksCount": "{count} {count:Rohling|Rohlinge}",
  "o1.look.parts": "Druck auf die geschnittenen Teile",
  "o1.look.partsCount": "{count} {count:Teil|Teile}",
  "o1.look.jig": "Druck in die Schablone",
  "o1.look.jigCount": "{count} {count:Aussparung|Aussparungen}",
  "inspector.nestSheet":
    "Auf einem Bogen verschachteln: {machines} ({width} × {height} mm)",
  "hint.nestSheet":
    "Die Auswahl auf einem Bogen verschachteln, den beide Maschinen fassen, jeweils ab der Ecke oben links der Platte, seine Ecken markiert: Der O1 druckt und der Schneider schneidet dasselbe Layout. Teile drehen gilt auch hier",
  "command.nestSheet": "Auf einem Bogen für Druck und Schnitt verschachteln",
  "words.nestSheet":
    "Bogen, Druck und Schnitt, gemeinsames Layout, O1, X1, C1, verschachteln",
  "laser.cutting": "Hole den Scan und suche den Druck …",
  "laser.cutDone":
    "{count} {count:Schnittlinie|Schnittlinien} um den Druck, auf der Ebene, die schneidet. Lass den Bogen so auf der Matte, wie er gescannt wurde.",
  "laser.cutNone":
    "Der Scan liegt unter der Zeichnung, aber nichts darauf ist deutlich dunkler oder bunter als das Papier gedruckt.",
  "laser.problemNoScan":
    "Der C1 hat noch keinen Scan: Starte einen mit „Scan starten“, am C1 oder in xTool Studio.",
  "laser.problemOutOfReach":
    "Dort kommt der rote Punkt nicht hin: Klicke weiter innen auf das Bett.",
  "laser.problemBedRaised":
    "Die Messung ist abgebrochen, und das Bett des {device} steht vielleicht noch angehoben. Miss die Höhe noch einmal, hier oder in xTool Studio: Das senkt das Bett zuerst ab.",
  "laser.problemLidOpen":
    "Der Deckel des {device} ist offen: Schließe ihn und versuche es noch einmal.",
  "laser.problemBusy":
    "Der {device} ist gerade mit etwas anderem beschäftigt: Warte, bis er fertig ist, und versuche es dann noch einmal.",
  "laser.problemWrongBoard":
    "Im O1 liegt keine Platte, die er scannen kann: Lege die große oder die kleine Druckplatte ein.",
  "laser.problemNoMaterial":
    "Im C1 ist keine Matte eingelegt: Lege die Matte mit dem Material ein und versuche es noch einmal.",
  "laser.problemScanFailed":
    "Der {device} konnte nicht scannen: Nimm weg, was hervorsteht, prüfe, ob das Fenster des Scanners sauber ist, und versuche es noch einmal.",
  "laser.problemHomeFailed":
    "Der {device} konnte nicht in seine Ausgangsposition fahren, die erste Fahrt des Scans, und hat nichts gescannt. Prüfe, ob Deckel und Türen geschlossen sind, die Platte flach an ihrem Platz liegt, nichts dem Kopf im Weg ist und er keinen Fehler zeigt, und starte den Scan dann noch einmal. Oder scanne die Platte in xTool Studio und hole diesen Scan mit „Letzten Scan holen“.",
  "laser.unpaired":
    "Kopple deinen X1, um sein Bett zu fotografieren: Promptline findet das Material darauf, und der Chat platziert deine Teile darauf.",
  "laser.search": "Suchen",
  "laser.searching": "Durchsuche das Netzwerk …",
  "laser.address": "IP-Adresse",
  "laser.pair": "Koppeln",
  "laser.pairAddress": "Per IP koppeln",
  "laser.pressButton":
    "Drücke jetzt die Taste am {device}, um Promptline zu erlauben.",
  "laser.paired": "Gekoppelt mit {name} unter {ip}.",
  "laser.camera": "Kamera",
  "laser.cameraFar": "Übersicht (Deckel)",
  "laser.cameraNear": "Nah (Laserkopf)",
  "laser.material": "Material",
  "laser.materialOther": "Anderes",
  "laser.thickness": "Dicke (mm)",
  "phone.jobTakes": "Dauert etwa {time}",
  "phone.jobHint": "geschätzt; der Laser meldet seine Zeit nicht",
  "phone.jobGuessed": "grob geschätzt, es ist noch kein Material gewählt",
  "phone.jobStart": "Läuft jetzt",
  "phone.jobLeft": "Noch etwa {time}",
  "phone.jobEnd": "fertig gegen {time}",
  "phone.jobOver": "Die geschätzte Zeit ist um: Sieh nach dem Laser.",
  "phone.jobStop": "Uhr stoppen",
  "phone.jobDone": "Fertig",
  "live.toggle": "Livebild",
  "live.far": "Übersicht",
  "live.near": "Nah",
  "live.camera": "Kamera",
  "live.mark": "LIVE",
  "live.fps": "{fps} Bilder/s",
  "live.off": "Livebild aus",
  "live.starting": "Livebild startet …",
  "live.paused": "Pausiert für ein Foto",
  "live.elsewhere":
    "Der X1 zeigt sein Livebild gerade woanders, zum Beispiel in Home Assistant oder xTool Studio.",
  "live.unavailable":
    "Livebild nicht verfügbar – Das Livebild erscheint, sobald der xTool X1 eingeschaltet und verbunden ist.",
  "live.unsupported":
    "Dieser Computer kann das Video des X1 (H.264) nicht entschlüsseln und zeigt darum kein Livebild.",
  "live.again": "Erneut versuchen",
  "live.stop": "Livebild beenden",
  "live.still": "Standbild · tippen für Livebild",
  "live.zoom": "Zoom",
  "live.zoomIn": "Vergrößern",
  "live.zoomOut": "Verkleinern",
  "live.zoomFit": "Bild einpassen",
  "live.zoomHint":
    "Livebild: Mausrad oder Pinch zoomt, Ziehen verschiebt, Doppelklick vergrößert oder passt ein; Tasten + − 0 und die Pfeile",
  "live.full": "Vollbild",
  "live.fullExit": "Vollbild beenden",
  "phone.liveTab": "Live",
  "phone.liveTitle": "Livebild",
  "phone.livePip": "Bild im Bild",
  "phone.liveStop": "Beenden",
  "phone.liveStart": "Livebild starten",
  "phone.liveSwitched": "Kamera gewechselt: {camera}",
  "phone.liveNoPip": "Bild im Bild geht in diesem Browser nicht.",
  "phone.liveNoPipApp":
    "Bild im Bild geht auf dem iPhone nur in Safari, nicht in der App auf dem Home-Bildschirm: Öffne {address} in Safari.",
  "phone.liveFrames":
    "Dieser Browser spielt das Video nicht ab: Einzelbilder, etwa zehn pro Sekunde.",
  "phone.liveIdle": "Das Livebild endete nach 10 Minuten ohne Berührung.",
  "phone.livePipEnded": "Bild im Bild endete nach 30 Minuten.",
  "phone.liveFailed": "Das Video spielt hier nicht ab.",
  "phone.liveBehind": "Etwa {seconds} s Verzögerung",
  "phone.liveSafari": "In Safari öffnen",
  "phone.liveSafariWhy": "Bild im Bild geht nur in Safari.",
  "phone.liveSafariOpened": "In Safari geöffnet",
  "phone.liveSafariPaste":
    "In Safari einfügen. Der Link gilt 2 Minuten und nur einmal.",
  "phone.liveSafariLink": "Link für Safari",
  "phone.liveSafariTrust":
    "Beim ersten Mal warnt Safari vor dem eigenen Zertifikat von Promptline: „Details einblenden“, dann „diese Website besuchen“.",
  "phone.liveSafariCopy": "Link kopieren",
  "phone.liveSafariCopied": "Kopiert",
  "phone.handoverExpired":
    "Der Link ist abgelaufen. Tippe in der App noch einmal auf „In Safari öffnen“.",
  "laser.live": "Livebild",
  "laser.liveHelp":
    "Zeigt, was eine Kamera des X1 gerade sieht: das Video der Übersichtskamera auch auf der Zeichenfläche, unter der Zeichnung, gerade dort, wo ihr Foto läge. Es pausiert für jedes Foto und endet, wenn Promptline verborgen ist oder 10 Minuten lang niemand etwas tut.",
  "laser.capture": "Foto aufnehmen",
  "laser.capturing": "Nehme das Foto auf …",
  "laser.shot":
    "{count} {count:Materialstück|Materialstücke} gefunden: {area} cm² zum Platzieren.",
  "laser.gleams":
    "{count} der Halter {count:ist vielleicht|sind vielleicht} nur ein Lichtreflex.",
  "laser.unsureEdges":
    "{count} {count:Kante|Kanten} des Materials, auf der Zeichenfläche gestrichelt, {count:ist|sind} nur geraten: Ein Schatten auf einer Platte sieht wie eine Kante aus. Prüf sie, bevor du dort schneidest, oder mach das Foto ohne den Schatten noch einmal.",
  "laser.shotNone":
    "Kein Material gefunden. Klares Acryl zeigt die Wabe: Sag dem Chat, wo es liegt.",
  "laser.holders":
    "{count} Halter auf dem Foto, etwa {count:eine Klemme|Klemmen}: kein Material. Halte {count:ihn|sie} frei, damit kein Teil darauf liegt.",
  "laser.holdersKept":
    "{count:Der|Die} {count} Halter auf dem Foto {count:wird|werden} freigehalten.",
  "laser.keepHolders": "Halter freihalten",
  "laser.holdersDone":
    "{count} {count:Fläche|Flächen} um die Halter freigehalten. Rückgängig nimmt sie zurück.",
  "laser.looksLike": "Sieht aus wie {material}",
  "laser.mayBe": "Vielleicht {material}",
  "laser.suggestionWhy":
    "Eine Vermutung aus Farbe und Maserung des größten Stücks, zu {percent} % sicher. Prüfe sie vor dem Schneiden.",
  "laser.take": "Übernehmen",
  "laser.taken": "Die Ebenen haben jetzt die Werte für {material}.",
  "laser.takenNoLayer":
    "{material} ist gewählt; keine Ebene hat einen Prozess, für den es Werte hat.",
  "laser.kind.poplar": "Pappelsperrholz",
  "laser.kind.birch": "Birkensperrholz",
  "laser.kind.walnut": "Nussbaum",
  "laser.kind.mdf": "MDF",
  "laser.kind.cardboard": "Pappe",
  "laser.kind.card": "Karton",
  "laser.kind.acrylic-white": "weißes Acrylglas",
  "laser.kind.acrylic-black": "schwarzes Acrylglas",
  "laser.kind.leather": "Leder",
  "laser.kind.slate": "Schiefer",
  "laser.showPhoto": "Foto/Scan anzeigen",
  "laser.keepPhoto": "Foto im Projekt speichern",
  "laser.showFound": "Materialerkennung anzeigen",
  "laser.removePhoto": "Foto/Scan entfernen",
  "laser.align": "Kamera ausrichten",
  "laser.alignHint":
    "Füge das Testkreuz hinzu, ritze es in xTool Studio auf Karton unter allen fünf Kreuzen, ohne es zu verschieben, dann richte aus.",
  "laser.addCross": "Testkreuz hinzufügen",
  "laser.aligning": "Suche die Kreuze …",
  "laser.measureHint":
    "Miss die Höhe wie in xTool Studio: Klicke auf „Höhe messen“, dann im Bild auf das Material; mit „Mehrere Punkte“ klickst du bis zu 9 Punkte an und dann auf „Messen“. Der Kopf fährt hin, misst mit dem roten Punkt und fährt zurück.",
  "laser.measure": "Höhe messen",
  "laser.experimental": "Experimentell",
  "laser.experimentalHint":
    "Noch nicht an einem echten X1 getestet: Der Kopf fährt dabei. Probier es mit Abstand zum Material und sag Bescheid, ob es klappt.",
  "laser.experimentalScanHint":
    "Noch nicht an einem echten O1 oder C1 getestet: Das Gerät fährt zum Scannen. Schau beim ersten Scan zu und sag Bescheid, ob es klappt.",
  "laser.actions": "Was das Gerät macht",
  "laser.help": "Was „{action}“ macht",
  "laser.captureHint":
    "Nimmt ein Foto des Betts mit der gewählten Kamera auf, mit Licht, und legt es gerade auf die Arbeitsfläche, für die Dicke oder die gemessene Höhe. Promptline findet das Material darauf, das das Verschachteln dann füllt.",
  "laser.tipCapture": "Das Bett fotografieren und das Material darauf finden",
  "laser.tipLive": "Eine Kamera des X1 live ansehen",
  "laser.tipCaptureMeasured":
    "Ein Foto, dann die Höhe des größten Stücks mit dem roten Punkt",
  "laser.tipOnMaterial":
    "Ein Foto mit Höhe, dein Design aufs größte Stück, dann xTool Studio",
  "laser.tipMeasure": "Die Höhe dort messen, wo du ins Bild klickst",
  "laser.tipMosaic": "Ein scharfes Foto der Auswahl mit der Nahkamera",
  "laser.tipAlign":
    "Die Kamera am geritzten Testkreuz auf den Laser ausrichten",
  "laser.tipScan": "Den letzten Scan der Matte vom C1 holen",
  "laser.tipCut":
    "Den Scan holen und um jede gedruckte Form eine Schnittlinie ziehen",
  "laser.tipFree": "Finden, was von einem benutzten Bogen noch frei ist",
  "laser.measurePoints": "Mehrere Punkte",
  "laser.measurePick":
    "Klicke auf das Material, wo der rote Punkt messen soll, nicht an einer Kante.",
  "laser.measurePickPoints":
    "Klicke bis zu 9 Punkte auf dem Material an, nicht an Kanten, dann auf „Messen“.",
  "laser.measurePickCount":
    "{points} von 9 Punkten: Klicke weitere an oder auf „Messen“.",
  "laser.measurePickGo": "Messen",
  "laser.measuring": "Messe mit dem roten Punkt …",
  "laser.measureAsk": "Mit dem roten Punkt messen?",
  "laser.measureDetail":
    "Der X1 fährt dafür seinen Laserkopf zu jeder Stelle und zurück, hebt dabei vielleicht kurz sein Bett und senkt es danach wieder. Schließe den Deckel, halte die Hände fern und lass nichts auf dem Bett, das höher ist als das Material an der Stelle.",
  "laser.measureGo": "Messen",
  "laser.measuredHeight":
    "Höhe {height} mm gemessen, wie xTool Studio sie zeigt.",
  "laser.measuredHeights":
    "{points} Punkte gemessen: {low} bis {high} mm, im Mittel {height} mm.",
  "laser.heightPhotoNow": "Das Foto liegt jetzt auf dieser Höhe.",
  "laser.heightPhotoNext": "Das nächste Foto liegt auf dieser Höhe.",
  "laser.heightKept": "Fotos liegen auf der gemessenen Höhe von {height} mm.",
  "laser.forgetHeight": "Verwerfen",
  "laser.measureDeclined": "Nichts wurde gemessen.",
  "laser.measureNoPiece":
    "Nichts wurde gemessen: Wo der rote Punkt hinkommt, liegt kein Material.",
  "laser.measureFailed": "Nichts wurde gemessen: {problem}",
  "laser.captureMeasured": "Foto mit Höhe",
  "laser.captureMeasuredHint":
    "Nimmt ein Foto mit der Übersichtskamera auf, misst die Höhe mit dem roten Punkt, sobald du es erlaubst, in der Mitte deines Designs, wo es auf dem Material liegt, sonst in der Mitte des größten Stücks, und legt das Foto auf diese Höhe, wie xTool Studio.",
  "laser.capturingMeasured": "Nehme das Foto auf und messe …",
  "laser.mosaicHint":
    "Detailfoto: Die Nahkamera fotografiert die Auswahl, sonst das größte Stück, sonst das ganze Bett, Teil für Teil, während der Kopf fährt – schärfer als die Übersichtskamera.",
  "laser.captureMosaic": "Detailfoto (Nahkamera)",
  "laser.onMaterial": "Aufs Material legen",
  "laser.onMaterialHint":
    "In einem Zug: ein Foto mit Höhe, dann kommt deine Auswahl, sonst die ganze Zeichnung, in Originalgröße mitten auf das größte gefundene Stück und öffnet sich in xTool Studio.",
  "laser.onMaterialDone": "Aufs Material gelegt und in xTool Studio geöffnet.",
  "laser.onMaterialTooLarge":
    "Mitten auf das größte Stück gelegt, aber größer als das Stück: Verschiebe oder verkleinere es, dann öffne es in xTool Studio.",
  "laser.onMaterialNothing":
    "Es gibt nichts zu platzieren: Zeichne oder wähle zuerst ein Design.",
  "laser.onMaterialNoPiece":
    "Auf dem Bett wurde kein Material gefunden, deshalb wurde nichts platziert.",
  "laser.onMaterialRefused":
    "Die Zeichnung hat sich inzwischen geändert, deshalb wurde nichts platziert und nichts in xTool Studio geöffnet. Versuch es noch einmal.",
  "laser.mosaicAsk": "Detailfoto mit der Nahkamera aufnehmen?",
  "laser.mosaicDetail":
    "Der X1 fährt seinen Laserkopf über {stops} Stellen des Betts und nimmt an jeder ein Foto auf, insgesamt etwa {minutes} Min., danach fährt der Kopf zurück. Schließe den Deckel und halte die Hände fern.",
  "laser.mosaicGo": "Fotos aufnehmen",
  "laser.startScan": "Scan starten",
  "laser.startScanGo": "Scannen",
  "laser.startScanning": "Frage den {device} …",
  "laser.scanDeclined": "Nicht gescannt: Der Scan wurde nicht bestätigt.",
  "laser.o1StartAsk": "Die Platte im O1 scannen?",
  "laser.o1StartDetail":
    "Der O1 fährt in die Ausgangsposition, misst, wie hoch die {board} steht, und fährt mit dem Scanner darüber, etwa {minutes} Min. Gedruckt wird nichts. Halte die Hände von der Platte fern.",
  "laser.c1StartAsk": "Die Matte im C1 scannen?",
  "laser.c1StartDetail":
    "Der C1 zieht die eingelegte Matte durch seinen Scanner, etwa eine Minute. Geschnitten wird nichts. Halte die Hände von der Matte fern.",
  "laser.scanStep.check": "Prüfe den {device} …",
  "laser.scanStep.home":
    "Der {device} fährt in die Ausgangsposition … ({done} von {of})",
  "laser.scanStep.measure":
    "Der {device} misst, wie hoch die Platte steht … ({done} von {of})",
  "laser.scanStep.scan": "Der {device} scannt … ({done} von {of})",
  "laser.scanStep.fetch": "Hole den Scan … ({done} von {of})",
  "laser.scanStep.stitch": "Setze die Streifen zusammen … ({done} von {of})",
  "laser.mosaicStarting": "Plane das Detailfoto …",
  "laser.mosaicProgress": "Detailfoto: {done} von {of} Fotos …",
  "laser.mosaicTaken": "Aus {stops} Fotos der Nahkamera zusammengesetzt.",
  "laser.mosaicDeclined": "Der Kopf blieb stehen: kein Detailfoto.",
  "laser.mosaicCancelled":
    "Nach {done} von {of} Fotos abgebrochen; der Kopf ist zurückgefahren, das Foto des Betts bleibt, wie es war.",
  "laser.mosaicCancel": "Detailfoto abbrechen",
  "laser.mosaicCancelling": "Halte nach dem laufenden Foto an …",
  "laser.mosaicOutside":
    "Die Auswahl liegt außerhalb des Betts des X1: Wähle etwas darauf aus, oder nichts für das ganze Bett.",
  "laser.aligned":
    "{found} von {of} Kreuzen gefunden; die Kamera ist ausgerichtet.",
  "laser.alignedWithin":
    "{found} von {of} Kreuzen gefunden; die Kamera ist ausgerichtet, jedes Kreuz auf {off} mm genau.",
  "laser.alignedNone":
    "Zu wenige Kreuze gefunden, um die Kamera danach auszurichten; sie bleibt, wie sie war. Liegt der geritzte Karton unter den Kreuzen, seitdem nicht verschoben, und ist der Deckel zu?",
  "laser.refusedThickness": "Die Dicke ist eine Zahl von 0 bis 60 mm.",
  "laser.problemUnreachable":
    "Der {device} antwortet nicht. Ist er an und im selben Netzwerk?",
  "laser.problemPairing": "Der {device} möchte neu gekoppelt werden.",
  "laser.problemPairingTimeout":
    "Niemand hat rechtzeitig die Taste am {device} gedrückt.",
  "laser.problemPairingBlocked": "Der {device} hat die Kopplung abgelehnt.",
  "laser.problemTimeout": "Der {device} hat zu lange nicht geantwortet.",
  "laser.problemClosed": "Die Verbindung zum {device} wurde getrennt.",
  "laser.problemRefused": "Der {device} hat abgelehnt: {message}",
  "laser.problemFailed": "Promptline konnte das nicht abschließen: {message}",
  "laser.problemTransfer":
    "Das Bild kam nicht vollständig an. Versuch es noch einmal.",
  "laser.problemCalibration":
    "Die Kamera des {device} hat keine Kalibrierung, die Promptline lesen kann. Öffne den {device} einmal in xTool Studio, das eine Kopie davon behält, und versuche es dann noch einmal.",
  "pass.title": "Drucke auf dem O1",
  "pass.none":
    "Druckt einmal: Farbe auf Weiß. Mehrere Drucke gehen auf dasselbe Objekt an dieselbe Stelle, jeder mit eigener Tinte und Maske.",
  "pass.add": "Druck hinzufügen",
  "pass.preset.acrylic": "Acryl von hinten (Nachtlicht)",
  "pass.preset.color-white-color": "Farbe · Weiß · Farbe",
  "pass.preset.transfer": "UV-DTF-Sticker",
  "pass.preset.transfer-gold": "UV-DTF-Sticker mit Goldfolie",
  "pass.print": "Druck {at}",
  "pass.file": "Druck {at} ({ink})",
  "pass.ink": "Tinte",
  "pass.ink.color": "Farbe",
  "pass.ink.color-white": "Farbe auf Weiß",
  "pass.ink.white": "Weiß",
  "pass.ink.varnish": "Lack",
  "pass.ink.raised-white": "Weiß erhaben",
  "pass.ink.raised-varnish": "Lack erhaben",
  "pass.ink.relief": "Relief aus Tiefenkarte",
  "pass.finish": "Oberfläche",
  "pass.finish.gloss": "Glänzend",
  "pass.finish.matte": "Matt",
  "pass.finish.gold": "Goldfolie",
  "pass.choke": "Weiß kleiner (mm)",
  "pass.thickness": "Höhe (mm)",
  "pass.show": "{name} zeigen",
  "pass.hide": "{name} ausblenden",
  "pass.up": "Früher drucken",
  "pass.down": "Später drucken",
  "pass.remove": "{name} entfernen",
  "pass.open": "In xTool öffnen",
  "pass.openAll": "Alle in xTool öffnen",
  "pass.mask": "Wo {name} druckt",
  "pass.start": "Beginnt mit",
  "pass.start.all": "Dem ganzen Bild",
  "pass.start.printed": "Allem außer Papierweiß",
  "pass.start.none": "Nichts",
  "pass.tool.pick": "Farbe wegnehmen",
  "pass.tool.pick-keep": "Farbe dazunehmen",
  "pass.tool.brush": "Pinsel dazu",
  "pass.tool.brush-off": "Pinsel weg",
  "pass.tolerance": "Toleranz (%)",
  "pass.connected": "Nur zusammenhängende Fläche",
  "pass.brush": "Pinsel (mm)",
  "pass.fillHoles": "Löcher füllen bis (mm²)",
  "pass.specks": "Krümel entfernen bis (mm²)",
  "pass.grow": "Wachsen (mm, unter 0 schrumpft)",
  "pass.smooth": "Kante glätten (mm)",
  "pass.invert": "Umkehren",
  "pass.clearMask": "Maske zurücksetzen",
  "pass.mirror": "Gespiegelt, von hinten gedruckt",
  "pass.align": "Auf Druck ausrichten",
  "pass.look.white": "Auf Material mit Weiß",
  "pass.look.bare": "Auf Material ohne Weiß",
  "pass.noPrint":
    "Druck {at} druckt nichts: Kein Bild auf dieser Platte hat einen sichtbaren Druck mit dieser Nummer.",
  "pass.unreadable":
    "Das Bild {name} konnte für seine Drucke nicht gelesen werden.",
  "pass.noScan":
    "Scanne zuerst die Platte des O1: „Scan starten“, oder hole den letzten Scan.",
  "pass.aligned":
    "Auf den Druck gelegt: um {dx} mm, {dy} mm verschoben, um {turn}° gedreht. Rest {residual} mm.",
  "pass.notAligned":
    "Der Scan zeigt nichts, was dem Bild in seiner Nähe gleicht.",
  "pass.hint.pick": "Klick auf eine Farbe des Bildes.",
  "pass.hint.brush": "Mal über das Bild.",
  "xtool.notInstalled":
    "xTool Studio ist nicht dort installiert, wo sein Installationsprogramm es ablegt.",
  "xtool.notStarted":
    "Das System hat xTool Studio nicht gestartet ({why}), etwa weil es als Administrator laufen soll oder ein Virenscanner es blockiert. Öffne die Datei dort selbst: {file}",
  "xtool.notOpened":
    "Die Zeichnung konnte nicht in xTool Studio geöffnet werden.",
  "xtool.newTab":
    "xTool Studio zeigt den neuen Stand in einem neuen Tab, „{tab}“. Den Tab „{earlier}“ mit dem alten Stand kannst du schließen, falls er noch offen ist.",
  "xtool.noValues":
    "{count} {count:Ebene hat|Ebenen haben} keine Leistung und keine Geschwindigkeit.",
  "xtool.noValuesWhy":
    "Ohne Werte: {layers}. xTool Studio würde dort mit 1 % Leistung bei 20 mm/s beginnen, was kaum etwas markiert. Wähl das Material über den Ebenen, das beides setzt, oder gib die Werte an der Ebene ein. Mach nur weiter, wenn du sie selbst in xTool Studio einstellst.",
  "xtool.openAnyway": "Trotzdem öffnen",
  "xtool.saveAnyway": "Trotzdem speichern",
  "xtool.left":
    "xTool Studio hat alles bis auf {count} {count:Objekt|Objekte} bekommen.",
  "xtool.leftWhy":
    "xTool Studio nimmt keine Bilder, die sich nicht lesen lassen, und keine Texte ohne Kontur: {names}.",
  "file.dxfKind": "DXF für Laser-Software",
  "file.pngKind": "PNG-Bild, 300 dpi",
  "file.dxfWhy": "DXF nimmt keine Bilder und keine Texte ohne Kontur: {names}.",
  "file.svgKind": "SVG für xTool Studio",
  "file.notExported": "„{file}“ konnte nicht exportiert werden.",
  "file.textsLeft":
    "In „{file}“ {count:fehlt|fehlen} {count} {count:Text|Texte}.",
  "file.textsWhy":
    "Diese Texte haben keine Kontur, wie ein älteres Promptline sie hinterließ: Schreibe sie mit dem Text-Werkzeug neu: {names}.",
  "file.import": "Importieren …",
  "file.importKind":
    "Zeichnungen, PDFs, Bilder, xTool-Studio- und xTool-Creative-Space-Projekte",
  "xs.group": "Gruppe",
  "xs.layer": "Ebene",
  "file.notImported": "„{file}“ konnte nicht importiert werden.",
  "file.importEmpty": "Sie enthält keine Formen, die Promptline zeichnen kann.",
  "file.otherTab":
    "Es wurde ein anderer Tab geöffnet, bevor Promptline fertig war. Geh zurück in den Tab der Zeichnung und starte noch einmal.",
  "file.webpUnread":
    "Promptline liest ein WebP über sein Fenster, das dieses nicht lesen konnte: {why}.",
  "import.title": "„{file}“ ist in der Zeichnung",
  "import.titles": "{count} Dateien sind in der Zeichnung",
  "import.hint":
    "Was die Maschine damit macht, nach Farben, Linien und Ebenennamen der Datei. Ändere hier, was nicht stimmt; ein Klick auf einen Namen wählt diese Formen aus.",
  "import.select": "Diese Formen auswählen",
  "import.reach": "F6 führt zu der Liste, um das zu ändern.",
  "import.lines": "Linien in {color}",
  "import.dashed": "Gestrichelte Linien",
  "import.centre": "Mittellinien",
  "import.area": "Gefüllte Flächen",
  "import.wide": "Breite Linien",
  "import.picture": "Zeichnung",
  "import.clear": "Ohne Farbe",
  "file.importLeft": "„{file}“ kam ohne einige seiner Elemente.",
  "file.importWhy": "Diese zeichnet Promptline noch nicht: {kinds}.",
  "file.pastedPdf": "Eingefügtes PDF",
  "file.pdfPictures": "Bilder",
  "file.pdfDashed": "gestrichelt",
  "file.pdfChanged": "„{file}“ kam mit einigen Änderungen.",
  "file.pdfLocked":
    "Das PDF ist mit einem Passwort geschützt: Öffne es in einem PDF-Programm und speichere es ohne Passwort.",
  "file.noPdf": "Sie enthält kein PDF.",
  "file.aiNoPdf":
    "Sie enthält kein PDF: Speichere sie in Illustrator mit „PDF-kompatible Datei erstellen“ oder als PDF.",
  "file.pdfLoose":
    "Text ohne Kontur blieb draußen, weil das PDF seine Schrift nicht enthält: {texts}. Wandle den Text dort, wo er entstand, in Konturen um, oder schreibe ihn mit dem Text-Werkzeug neu.",
  "file.pdfPartly":
    "{count} {count:Pfad reicht|Pfade reichen} über eine Schnittmaske hinaus und {count:kam|kamen} ganz.",
  "file.pdfPagesLeft":
    "Die Seiten {pages} blieben draußen: Eine Zeichnung hat höchstens {max} Platten, und neben Varianten keine weiteren.",
  "file.pdf.gradient": "Verläufe blieben draußen.",
  "file.pdf.pattern": "Muster kamen schwarz.",
  "file.pdf.dash":
    "Gestrichelte Linien kamen durchgezogen, auf eine eigene Ebene: Falze werden geritzt.",
  "file.pdf.mask": "Schatten und Verblassendes kamen ganz, ohne Transparenz.",
  "file.pdf.vertical-text": "Senkrechter Text blieb draußen.",
  "file.pdf.large-picture": "Bilder über 40 Megapixel blieben draußen.",
  "file.pdf.unreadable-picture":
    "Bilder, die sich nicht lesen ließen, blieben draußen.",
  "settings.title": "Einstellungen",
  "settings.close": "Einstellungen schließen",
  "settings.closeShort": "Schließen",
  "settings.general": "Allgemein",
  "settings.canvas": "Zeichenfläche",
  "settings.tools": "Werkzeuge von Hand",
  "settings.chat": "Chat",
  "settings.other": "Andere Agenten und Updates",
  "sharing.title": "Auf mehreren Rechnern",
  "sharing.intro":
    "Materialien, Vorlagen, Rezepte und Preise sind auf all deinen Rechnern gleich. Wähle dafür auf jedem denselben Ordner, etwa in Nextcloud, OneDrive oder iCloud. Promptline selbst sendet nichts.",
  "sharing.choose": "Ordner wählen …",
  "sharing.choose.title": "Ordner für die gemeinsame Bibliothek",
  "sharing.choose.button": "Hier teilen",
  "sharing.other": "Anderer Ordner …",
  "sharing.now": "Jetzt abgleichen",
  "sharing.show": "Ordner zeigen",
  "sharing.leave": "Nicht mehr teilen",
  "sharing.leave.ask": "Die Bibliothek auf diesem Rechner nicht mehr teilen?",
  "sharing.leave.detail":
    "Alles bleibt auf diesem Rechner und im Ordner. Änderungen gehen nur nicht mehr hin und her.",
  "sharing.state.off": "Nicht geteilt.",
  "sharing.state.waiting": "Wird abgeglichen …",
  "sharing.state.ready": "Gleich mit dem Ordner, abgeglichen am {time}.",
  "sharing.state.missing":
    "Der Ordner ist gerade nicht da. Hier geht alles weiter und wird abgeglichen, sobald er wieder da ist.",
  "sharing.state.newer":
    "Ein neueres Promptline hat diesen Ordner geschrieben. Aktualisiere Promptline auf diesem Rechner.",
  "sharing.state.refused":
    "Der Ordner lässt sich nicht lesen oder beschreiben. Prüfe, ob du dort schreiben darfst und ob Platz frei ist.",
  "sharing.count.materials": "{count} geänderte Materialien",
  "sharing.count.templates": "{count} Vorlagen",
  "sharing.count.recipes": "{count} Rezepte",
  "sharing.count.settings": "{count} Preise und Werte",
  "sharing.count.blanks": "{count} Rohlinge",
  "sharing.count.stock": "{count} im Lager",
  "sharing.count.orders": "{count} Aufträge",
  "sharing.count.results": "{count} Ergebnisse",
  "sharing.shelf.materials": "Material",
  "sharing.shelf.templates": "Vorlage",
  "sharing.shelf.recipes": "Rezept",
  "sharing.shelf.settings": "Einstellung",
  "sharing.shelf.blanks": "Rohling",
  "sharing.shelf.stock": "Lagerposten",
  "sharing.shelf.orders": "Auftrag",
  "sharing.shelf.results": "Ergebnis",
  "sharing.aside": "Aufgehobene Fassungen: {count}",
  "sharing.aside.hint":
    "Zwei Rechner haben dasselbe geändert, bevor sie sich abgeglichen haben. Die spätere Änderung gilt, das hier ist die andere.",
  "sharing.back": "Diese Fassung nehmen",
  "sharing.forget": "Diese Fassung löschen",
  "settings.theme": "Erscheinungsbild",
  "settings.theme.system": "System",
  "settings.theme.light": "Hell",
  "settings.theme.dark": "Dunkel",
  "settings.language": "Sprache",
  "settings.language.system": "System",
  "settings.gridShown": "Raster einblenden",
  "settings.gridSpacing": "Rasterabstand",
  "settings.gridSpacing.auto": "Nach dem Zoom",
  "settings.snapping": "Am Raster ausrichten",
  "settings.bedPhotoShown": "Foto/Scan einblenden",
  "settings.bedFoundShown": "Materialerkennung einblenden",
  "settings.nudge": "Pfeiltasten bewegen um",
  "settings.bigNudge": "Mit Umschalt um",
  "settings.copyOffset": "Kopien liegen versetzt um",
  "settings.uiScale": "Größe von Schrift und Knöpfen",
  "settings.uiScale.hint":
    "Die Zeichnung behält ihren eigenen Zoom. Ein kleines Fenster macht sie nur so groß, dass alles Platz hat.",
  "takes.uiScale": "Erlaubt ist eine Größe der Liste, von 90 bis 150 %.",
  "settings.sidebarWidth": "Breite der Seitenleiste",
  "settings.copyOffset.hint":
    "Duplikate und eingefügte Kopien; 0 legt sie an dieselbe Stelle.",
  "settings.claudeCommand": "Claude Code",
  "settings.claudeModel": "Modell",
  "settings.claudeModel.hint":
    "Das Modell, mit dem Claude Code im Chat arbeitet; ohne Wahl das deines Abos.",
  "settings.claudeModel.default": "Standard",
  "settings.claudeModel.auto": "Automatisch",
  "settings.claudeModel.opus": "Opus",
  "settings.claudeModel.sonnet": "Sonnet",
  "settings.claudeModel.haiku": "Haiku",
  "settings.claudeCommand.hint":
    "Der Befehl, der es startet, etwa claude oder der Pfad seines Programms.",
  "settings.mcpPort": "Port des MCP-Servers",
  "settings.mcpPort.hint": "Nur auf diesem Computer; gilt nach einem Neustart.",
  "keys.title": "Bilder",
  "keys.hint":
    "Der Chat erzeugt Bilder mit ChatGPT über Codex oder mit einem eigenen Schlüssel: mit der OpenAI-API, mit Nano Banana von Google oder mit beiden über OpenRouter, bei dem du dich mit einem Klick anmeldest; und 3D-Modelle aus Bildern online mit fal.ai und einem eigenen Schlüssel. Die Schlüssel bewahrt der Schlüsselbund des Systems auf. Wie Bilder entstehen, wählst du unter dem Chat.",
  "keys.openai": "OpenAI-API-Schlüssel",
  "keys.fal": "fal.ai-API-Schlüssel, für 3D-Modelle online",
  "keys.saved": "Im Schlüsselbund gespeichert",
  "keys.save": "Speichern",
  "keys.remove": "Entfernen",
  "keys.removeNamed": "Den Schlüssel von {name} entfernen",
  "keys.empty": "Braucht einen Schlüssel mit 1 bis 400 Zeichen.",
  "keys.noKeychain":
    "Dieses System hat keinen Schlüsselbund und bewahrt daher keinen Schlüssel auf.",
  "keys.google": "Gemini-API-Schlüssel von Google, für Nano Banana",
  "keys.openrouter": "OpenRouter-Schlüssel, für Nano Banana und GPT Image",
  "keys.signIn": "Mit OpenRouter anmelden",
  "keys.signInHint":
    "Öffnet OpenRouter im Browser; sobald du es dort erlaubst, bekommt Promptline einen eigenen Schlüssel, den der Schlüsselbund aufbewahrt.",
  "keys.signingIn": "Warte im Browser auf OpenRouter …",
  "keys.cancelled": "Die Anmeldung bei OpenRouter wurde abgebrochen.",
  "keys.timeout":
    "Die Anmeldung bei OpenRouter hat länger als 10 Minuten gedauert: bitte neu anmelden.",
  "keys.failed":
    "OpenRouter hat keinen Schlüssel gegeben: bitte neu anmelden oder einen Schlüssel von seiner Seite speichern.",
  "keys.creditLeft": "Guthaben bei OpenRouter: {left}",
  "keys.creditSpent": "Dieser Schlüssel hat bei OpenRouter {spent} ausgegeben",
  "keys.addCredit": "Guthaben aufladen",
  "keys.addCreditNamed": "Guthaben auf der Seite von OpenRouter aufladen",
  "openrouter.title": "Promptline und OpenRouter",
  "openrouter.signedIn":
    "Promptline ist bei OpenRouter angemeldet. Du kannst diesen Tab schließen und zu Promptline zurückkehren.",
  "openrouter.notSignedIn":
    "Promptline ist nicht bei OpenRouter angemeldet: {why} Melde dich in den Einstellungen von Promptline neu an.",
  "keys.get": "Schlüssel holen",
  "keys.getNamed":
    "Einen Schlüssel für {name} auf der Seite des Anbieters holen",
  "keys.invalid":
    "Der Anbieter nimmt diesen Schlüssel nicht an: bitte prüfen und noch einmal speichern.",
  "keys.budgetHint":
    "Begrenzt, was die Bilder deiner eigenen Schlüssel im Monat kosten, in US-Dollar, wie die Anbieter abrechnen; leer für keine Grenze. Der Chat zeigt, was jeder Auftrag kostet, nach den Preisen der Anbieter vom {date}.",
  "keys.spent": "Diesen Monat: {spent}",
  "keys.spentBudget": "Diesen Monat: {spent} von {budget}",
  "mcpClients.title": "MCP-Clients",
  "mcpClients.hint":
    "Ein Agent außerhalb des Chats, etwa Claude Code im Terminal, ruft Promptline mit einem eigenen Token auf. Hier erlaubst du ihn; zurückgenommen gilt sein Token nicht mehr.",
  "mcpClients.none": "Noch kein Client erlaubt.",
  "mcpClients.name": "Neuer Client",
  "mcpClients.placeholder": "Claude Code im Terminal",
  "mcpClients.allow": "Erlauben",
  "mcpClients.revoke": "Zurücknehmen",
  "mcpClients.revokeNamed": "{name} zurücknehmen: sein Token gilt nicht mehr",
  "mcpClients.detail": "Erlaubt {created} · zuletzt {used}",
  "mcpClients.never": "nie",
  "mcpClients.made": "Das Token von {name}, nur dieses eine Mal angezeigt:",
  "mcpClients.command": "Promptline in Claude Code im Terminal hinzufügen:",
  "mcpClients.copy": "Kopieren",
  "mcpClients.copied": "Kopiert",
  "mcpClients.noServer":
    "Der MCP-Server ist nicht gestartet, daher kann gerade kein Client ihn aufrufen.",
  "mcpClients.refused.name":
    "Ein Client braucht einen Namen mit 1 bis 40 Zeichen.",
  "mcpClients.refused.taken": "Ein anderer Client hat diesen Namen schon.",
  "settings.checkForUpdates": "Nach Updates suchen",
  "takes.theme": "Erlaubt sind System, Hell oder Dunkel.",
  "takes.language": "Erlaubt sind System, Deutsch oder Englisch.",
  "takes.gridShown": "Erlaubt ist an oder aus.",
  "takes.gridSpacing":
    "Erlaubt sind nach dem Zoom, oder 0,1, 0,5, 1, 2, 5 oder 10 mm.",
  "takes.snapping": "Erlaubt ist an oder aus.",
  "takes.bedPhotoShown": "Erlaubt ist an oder aus.",
  "takes.bedFoundShown": "Erlaubt ist an oder aus.",
  "takes.nudge": "Erlaubt ist eine Länge von 0,01 bis 1000 mm.",
  "takes.bigNudge": "Erlaubt ist eine Länge von 0,01 bis 1000 mm.",
  "takes.copyOffset": "Erlaubt ist eine Länge von 0 bis 1000 mm.",
  "takes.hourlyRate": "Erlaubt ist ein Betrag von 0 bis 10000.",
  "takes.setupCost": "Erlaubt ist ein Betrag von 0 bis 10000.",
  "takes.materialPrice": "Erlaubt ist ein Betrag von 0 bis 10000.",
  "takes.margin": "Erlaubt ist ein Aufschlag von 0 bis 1000 %.",
  "settings.pricing": "Preise",
  "settings.hourlyRate": "Maschinenstunde",
  "settings.setupCost": "Einrichtung je Auftrag",
  "settings.materialPrice": "Material je m²",
  "settings.materialPrice.hint":
    "Für das Rechteck um alle Teile. Der Inspektor rechnet den Preis, wenn nichts ausgewählt ist.",
  "settings.margin": "Aufschlag",
  "settings.quote": "Angebot",
  "settings.machineRate": "Maschinenstundensatz",
  "settings.machineRate.hint":
    "Eine Stunde einer Maschine. Die Zahlen des Angebots sind zuerst leer, damit kein Angebot sie nur vorgibt: Es sagt, welche fehlen.",
  "settings.labourRate": "Stundensatz Arbeit",
  "settings.labourRate.hint": "Eine Stunde deiner eigenen Arbeit.",
  "settings.jobMinutes": "Zusätzliche Minuten je Auftrag",
  "settings.jobMinutes.hint":
    "Einrichten, Schleifen und Verpacken, einmal je Auftrag, wie viele Stücke es auch sind.",
  "settings.quoteMargin": "Aufschlag",
  "settings.vatRate": "Umsatzsteuer",
  "settings.vatRate.hint":
    "0 als Kleinunternehmer ohne Umsatzsteuer (§ 19 UStG), 19 für den Regelsatz in Deutschland.",
  "settings.currency": "Währung",
  "settings.currency.hint":
    "Aller Preise und Angebote, wie ISO 4217 sie nennt, etwa EUR, CHF oder USD. Kein Betrag wird umgerechnet.",
  "takes.machineRate": "Erlaubt ist ein Betrag von 0 bis 10000 oder nichts.",
  "takes.labourRate": "Erlaubt ist ein Betrag von 0 bis 10000 oder nichts.",
  "takes.jobMinutes": "Erlaubt sind ganze Minuten von 0 bis 1440 oder nichts.",
  "takes.quoteMargin":
    "Erlaubt ist ein Aufschlag von 0 bis 1000 % oder nichts.",
  "takes.vatRate": "Erlaubt ist ein Satz von 0 bis 100 % oder nichts.",
  "takes.currency": "Erlaubt ist ein Code aus drei Buchstaben, etwa EUR.",
  "settings.machines": "Eigene Maschinen",
  "takes.machines":
    "Erlaubt sind bis zu 20 Maschinen, jede mit Namen und Maßen in ihren Bereichen.",
  "price.title": "Preis",
  "price.quantity": "Stückzahl",
  "price.material": "Material",
  "price.laser": "Laserzeit",
  "price.setup": "Einrichtung",
  "price.each": "Je Stück",
  "price.total": "Gesamt",
  // A project made on several devices: its steps, the offset between them, their
  // checks and their price (docs/decisions/0503-a-project-on-several-devices-goes-step-by-step.md).
  "price.device": "Zeit {device} ({time})",
  "price.ink": "Tinte des O1",
  // The quote of a job: its sheet, its PDF and the figures of the business that it needs.
  "quote.menu": "Angebot …",
  "quote.title": "Angebot",
  "quote.hint":
    "Was der Entwurf in der Herstellung kostet und was du dafür verlangst, nach den Zahlen der Einstellungen und den Preisen der Materialbibliothek.",
  "quote.count": "Stückzahl",
  "quote.assemblyField": "Montage je Stück",
  "quote.assemblyHint":
    "Minuten für Zusammenbau und Nacharbeit je Stück; 0, wo der Kunde selbst baut.",
  "quote.fromGuide": "Aus der Anleitung {guide}: {time}",
  "quote.date": "Datum",
  "quote.plates": "Platten und Maschinen",
  "quote.material": "Material: {name}",
  "quote.noMaterial": "Kein Material gewählt",
  "quote.sheets": "Teile {mm} mm dick, zum Preis dieses Materials",
  "quote.useSheet": "{share} einer Platte ({size})",
  "quote.useM2": "{area} m² ({size})",
  "quote.usePiece": "{count} × Rohling",
  "quote.laser": "Laser",
  "quote.perPiece": "Je Stück",
  "quote.materials": "Material",
  "quote.machines": "Maschinenzeit",
  "quote.assembly": "Montage",
  "quote.minutes": "{minutes} Min.",
  "quote.pieceCost": "Kosten je Stück",
  "quote.setup": "Zusatzarbeit einmal je Auftrag",
  "quote.totals": "Preis",
  "quote.one": "1 Stück",
  "quote.many": "{count} Stück",
  "quote.costs": "Kosten",
  "quote.margin": "Aufschlag ({rate} %)",
  "quote.net": "Netto",
  "quote.vat": "USt. ({rate} %)",
  "quote.gross": "Gesamt inkl. USt.",
  "quote.total": "Gesamt",
  "quote.each": "Je Stück",
  "quote.ruleMaterial":
    "Material: das Rechteck um die Teile jeder Platte, mit {margin} mm rundum für die Schnittkante. Bei einem Preis je Platte zählt sein Anteil an einer Materialplatte, höchstens eine ganze, wenn die Teile auf eine passen; bei einem Preis je Stück zählt ein Rohling für jeden nachgezeichneten oder gescannten Umriss.",
  "quote.ruleTime":
    "Zeiten, wie Promptline sie aus dem Entwurf rechnet; xTool Studio kann etwas mehr oder weniger angeben.",
  "quote.smallBusiness": "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.",
  "quote.noVat": "Es wird keine Umsatzsteuer berechnet.",
  "quote.needs": "Für das Angebot fehlt noch:",
  "quote.need.parts": "ein Entwurf mit einem Teil, das eine Maschine fertigt",
  "quote.need.material":
    "ein Material für die Zeichnung, gewählt unter Materialien",
  "quote.need.materialPrice":
    "der Preis von {material} in der Materialbibliothek",
  "quote.need.machineRate":
    "der Maschinenstundensatz in den Einstellungen unter Angebot",
  "quote.need.labourRate":
    "der Stundensatz für Arbeit in den Einstellungen unter Angebot",
  "quote.need.jobMinutes":
    "die zusätzlichen Minuten je Auftrag in den Einstellungen unter Angebot (0 für keine)",
  "quote.need.quoteMargin":
    "der Aufschlag in den Einstellungen unter Angebot (0 für keinen)",
  "quote.need.vatRate":
    "die Umsatzsteuer in den Einstellungen unter Angebot: 0 als Kleinunternehmer, sonst etwa 19",
  "quote.pdf": "Als PDF sichern …",
  "quote.saved": "Gesichert als {name}.",
  "quote.notSaved":
    "Das PDF konnte nicht gesichert werden. Ist es in einem anderen Programm geöffnet, schließ es dort und sichere noch einmal. ({why})",
  "quote.close": "Schließen",
  "quote.failed":
    "Das Angebot ließ sich nicht rechnen. Ändere ein Feld für einen neuen Versuch; „Problem melden …“ sagt, was schiefging.",
  "quote.pdfFailed": "Das PDF ließ sich nicht machen. Versuche es noch einmal.",
  "quote.wait": "Wird gerechnet …",
  "order.fileTooLarge": "„{file}“ ist zu groß für eine Liste.",
  "order.fileTooLargeDetail":
    "Eine Liste von Namen oder Bestellungen hat höchstens 1 MB, das sind Zehntausende Zeilen. Speichere sie aus deiner Tabellenkalkulation als CSV, ohne Bilder.",
  "order.timeDevices": "Zeit",
  "steps.title": "Schritte",
  "steps.print": "{device} druckt",
  "steps.cut": "{device} schneidet",
  "steps.engrave": "{device} graviert",
  "steps.score": "{device} ritzt",
  "steps.noDevice": "kein Gerät",
  "steps.pass": "Durchgang {at}",
  "steps.plate": "Platte {at}",
  "steps.open": "In xTool Studio öffnen: nur der Job des {device}",
  "steps.alignMarks":
    "Die drei Marken suchen, die der O1 gedruckt hat, wo der Druck im {device} liegt, und die Schnittlinien darauf legen",
  "steps.done": "Erledigt",
  "steps.doneHint": "Abhaken, sobald der {device} ihn gemacht hat",
  "steps.state.open": "offen",
  "steps.state.opened": "in xTool geöffnet",
  "steps.state.done": "erledigt",
  "steps.next": "Als Nächstes: {device}",
  "steps.allDone": "Alle Schritte erledigt",
  "steps.cutter": "Das Gerät, das den Druck schneidet",
  "steps.mat": "Die Matte des C1",
  "steps.mat.adhesive-12": "Klebematte 12″",
  "steps.mat.electrostatic": "elektrostatische Matte",
  "steps.offset": "Versatz {pair}: X {x}, Y {y} mm",
  "steps.measure": "Versatz {pair} messen",
  "steps.waitConfirm":
    "Schritt {before} ist noch nicht erledigt: Sein Material geht zuerst durch den {device}. Schritt {at} trotzdem öffnen?",
  "steps.anyway": "Trotzdem öffnen",
  "steps.waitDetail":
    "Zuerst geöffnet, landet sein Job auf Material, das der Schritt davor noch nicht gemacht hat.",
  "steps.cancel": "Abbrechen",
  "offset.menu": "Versatz zwischen Geräten messen …",
  "words.device-offset":
    "Versatz, kalibrieren, ausrichten, drucken und schneiden, O1, X1, C1, Schritte",
  "offset.title": "Versatz zwischen Geräten",
  "offset.pair": "Geräte",
  "offset.value": "X {x} mm, Y {y} mm",
  "offset.kept":
    "Gespeichert: {value}. Die Jobs des {device} nach einem Druck verschieben sich darum.",
  "offset.none":
    "Noch nicht gemessen: Die Jobs nach einem Druck bleiben, wo die Zeichnung sie hat.",
  "offset.step1":
    "Der O1 druckt zwei Skalen nummerierter Liniengruppen und drei Kreuze auf Papier oder Karton, auf seiner großen Platte.",
  "offset.openPrint": "Druck in xTool Studio öffnen",
  "offset.step2.x1":
    "Leg den Druck in den X1, wie du deine Drucke einlegen wirst. Der X1 ritzt neben jede gedruckte Linie eine und auf jedes gedruckte Kreuz eines.",
  "offset.step2.c1":
    "Leg den Druck auf die Matte des C1, wie du deine Drucke auflegen wirst. Der C1 schneidet neben jede gedruckte Linie eine in die oberste Schicht und auf jedes gedruckte Kreuz eines.",
  "offset.openCut": "Linien des {device} in xTool Studio öffnen",
  "offset.step3":
    "Gib die Nummer der Liniengruppe mit der größten Überdeckung ein, in X und in Y.",
  "offset.x": "Gruppe in X",
  "offset.y": "Gruppe in Y",
  "offset.range": "Gib eine ganze Zahl zwischen 1 und {max} ein.",
  "offset.keep": "Übernehmen",
  "offset.forget": "Vergessen",
  "offset.close": "Schließen",
  "offset.keptNow": "Übernommen: {value}.",
  "offset.again": "Ein zweiter Test beginnt dabei und macht ihn feiner.",
  "offset.edge":
    "Eine Gruppe am Rand passte: Der Versatz kann noch größer sein. Mach den Test noch einmal; er beginnt beim übernommenen Versatz.",
  "offset.forgotten": "Der Versatz ist vergessen.",
  "offset.opened": "In xTool Studio geöffnet: {name}.",
  "offset.notOpened":
    "Der Test hat sich nicht in xTool Studio geöffnet: {reason}",
  "offset.printFile": "Versatztest {pair} – Druck",
  "offset.cutFile": "Versatztest {pair} – Linien",
  "laser.deviceOffset": "Versatz zum X1 oder C1",
  "laser.tipDeviceOffset":
    "Einmal messen, wo der X1 oder der C1 einen Druck des O1 schneidet",
  "laser.deviceOffsetHint":
    "Der O1 druckt einen Test aus zwei Skalen, der X1 oder der C1 macht seine Linien daneben, und du gibst die Liniengruppen ein, die sich am besten überdecken. Promptline speichert den Versatz und verschiebt die Jobs nach einem Druck darum. Die Tests öffnen sich in xTool Studio; Promptline startet keinen Job.",
  "settings.colorInkPrice": "Flasche Farbtinte",
  "settings.colorInkPrice.hint":
    "Zu 125 ml, wie xTool Studio die Tinte des O1 rechnet.",
  "settings.whiteInkPrice": "Flasche weiße Tinte, fest",
  "settings.whiteInkPrice.hint":
    "Zu 290 ml, wie xTool Studio die Tinte des O1 rechnet.",
  "settings.flexibleWhiteInkPrice": "Flasche weiße Tinte, flexibel",
  "settings.varnishInkPrice": "Flasche Lack",
  "takes.colorInkPrice": "Erlaubt ist ein Betrag von 0 bis 10000.",
  "takes.whiteInkPrice": "Erlaubt ist ein Betrag von 0 bis 10000.",
  "takes.flexibleWhiteInkPrice": "Erlaubt ist ein Betrag von 0 bis 10000.",
  "takes.varnishInkPrice": "Erlaubt ist ein Betrag von 0 bis 10000.",
  "takes.deviceOffsets": "Erlaubt sind Versätze bis 20 mm, je Gerätepaar.",
  "settings.deviceOffsets": "Versätze zwischen Geräten",
  "check.print-height":
    "{count} {count:Schritt|Schritte} des {machine} {count:schneidet|schneiden} einen Druck des O1, der höher als {size} mm ist: xTool Studio warnt, da der Laserkopf ihn streifen kann.",
  "check.print-limit":
    "{count} {count:Schritt|Schritte} des {machine} {count:schneidet|schneiden} einen Druck des O1, der höher als {size} mm ist; das lehnt xTool Studio ab: Drucke weniger Schichten.",
  "check.too-thick":
    "{count} {count:Schritt|Schritte} des {machine} {count:nimmt|nehmen} Material, das dicker ist als die {size} mm, die er nimmt.",
  "check.vinyl-laser":
    "{count} {count:Objekt ist|Objekte sind} Folie auf einer Platte, die der {machine} schneidet. Folie ist PVC, das unter einem Laser Chlor freisetzt: Schneide sie auf dem C1.",
  "check.unsafe-material":
    "Das Material {material} gehört nicht in einen Laser: Es setzt giftiges Gas frei, zerfrisst die Maschine oder fängt Feuer. Nimm ein anderes Material oder schneide es auf dem C1.",
  "check.step-order":
    "{count} {count:Schritt wurde|Schritte wurden} geöffnet oder erledigt vor dem Schritt, den {count:sein|ihr} Material zuerst durchläuft.",
  "check.other-sheet":
    "{count} {count:Teil ist|Teile sind} {size} mm dick, die Ebene {layer} schneidet {count:es|sie} aber mit den Werten für eine andere Dicke. Leg {count:es|sie} auf eine eigene Ebene mit Werten für {size} mm.",
  "takes.sidebarWidth":
    "Erlaubt sind 260 bis 1600 Pixel; zieh am linken Rand der Seitenleiste.",
  "takes.claudeCommand":
    "Erlaubt ist ein Befehl ohne Anführungszeichen, etwa claude.",
  "takes.claudeModel": "Erlaubt ist ein Modell der Liste.",
  "takes.chatAgent": "Erlaubt ist Claude oder ChatGPT.",
  "palette.title": "Befehle und Chat",
  "file.updates": "Nach Updates suchen …",
  "file.reportProblem": "Problem melden …",
  "canvas.tabbed": "{name} ausgewählt, {at} von {of}",
  "problem.title": "Problem melden",
  "problem.intro":
    "Promptline behält seine letzten Fehler nur auf diesem Computer. Der Bericht unten enthält keine Pfade, Dateinamen, Adressen oder Seriennummern: Lies ihn, kopiere ihn und füge ihn mit dem, was du gemacht hast, in ein neues Issue auf GitHub ein.",
  "problem.reading": "Die Fehler werden gelesen …",
  "problem.copy": "Kopieren",
  "problem.issue": "Kopieren und GitHub öffnen",
  "problem.copied": "Kopiert. Füge ihn in das Issue ein.",
  "update.title": "Update",
  "update.available": "Promptline {version} kann geladen werden.",
  "update.button": "Update",
  "update.download": "Laden und installieren",
  "update.downloading": "Wird geladen … {percent} % von {total}",
  "update.ready":
    "Promptline {version} ist installiert. Starte neu, um es zu nutzen; sonst startet es beim nächsten Öffnen.",
  "update.restart": "Jetzt neu starten",
  "update.later": "Später",
  "update.checking": "Suche nach Updates …",
  "update.current": "Promptline {version} ist die neueste Version.",
  "update.error": "Das Update hat nicht geklappt: {message}",
  "update.page": "Downloadseite öffnen",
  "update.notes": "Was ist neu",
  "update.close": "Schließen",
  "update.off": "Nur ein installiertes Promptline aktualisiert sich selbst.",
  "chat.quick": "Schnellaktionen",
  "palette.placeholder": "Befehl suchen oder den Chat fragen …",
  "palette.ask": "Im Chat fragen: „{prompt}“",
  "palette.none": "Nichts gefunden.",
  "palette.kind.ask": "Chat",
  "palette.kind.recipe": "Rezept",
  "palette.panel.chat": "Chat zeigen",
  "palette.panel.layers": "Ebenen zeigen",
  "palette.panel.inspector": "Inspektor zeigen",
  "palette.panel.history": "Verlauf zeigen",
  "palette.panel.features": "Aufbau zeigen",
  "palette.search": "Befehl suchen ({keys})",
  "palette.searchLabel": "Befehl suchen",
  "task.add": "Hinzufügen",
  "task.make": "Herstellen",
  "task.arrange": "Anordnen",
  "task.shape": "Form",
  "task.picture": "Bild",
  "task.laser": "Laser",
  "task.edit": "Bearbeiten",
  "task.view": "Ansicht",
  "task.file": "Datei",
  "inspector.moreActions": "Mehr …",
  "inspector.moreHint": "Alles Weitere für die Auswahl, nach Aufgaben",
  "inspector.engraving": "Gravur",
  "hint.engraving":
    "Wie der Laser das Bild graviert: wie es kam, in Graustufen oder in schwarzen und weißen Punkten",
  "hint.stamp":
    "Ein Stempel aus der Auswahl: gespiegelt, der Rest weggraviert, und ausgeschnitten",
  "hint.group": "Die ausgewählten Objekte als eine Gruppe zusammenhalten",
  "hint.ungroup": "Die Gruppe in ihre Objekte auflösen",
  "hint.join":
    "Offene Pfade, deren Enden sich treffen, zu einem Pfad verbinden",
  "add.search": "Suchen",
  "add.none": "Nichts passt zu „{query}“.",
  "command.sticker": "Sticker aus der Auswahl",
  "command.lettersStencil": "Stege für Buchstaben",
  "command.lettersWeld": "Buchstaben verbinden",
  "command.fitsPlace": "Weitere Kopien platzieren",
  "command.repeatGrid": "Als Gitter wiederholen",
  "command.repeatCircle": "Im Kreis wiederholen",
  "command.contourOut": "Kontur außen",
  "command.contourIn": "Kontur innen",
  "command.along": "Text an Kurve",
  "command.arcFrom": "Radius für Text übernehmen",
  "command.textAlign": "Textzeilen: {name}",
  "command.work": "Das macht die Maschine: {name}",
  "command.workLayer": "Ebene der Auswahl zeigen",
  "command.engraveAs": "Gravieren als {name}",
  "command.rasterReset": "Anpassungen zurücksetzen",
  "command.tool": "Werkzeug: {name}",
  "words.polygon": "Sechseck, Dreieck, Fünfeck, Achteck, Polygon",
  "words.tag": "Schlüsselanhänger, Etikett, Schild",
  "words.coaster": "Bierdeckel, rund",
  "words.qr-code": "Code, Link, URL, Webadresse, WLAN, Kontakt, Visitenkarte",
  "words.barcode": "Strichcode, EAN, Artikelnummer, DataMatrix",
  "words.cake-topper": "Torte, Kuchen, Name, Hochzeit",
  "words.finger-box": "Kiste, Kasten, Schachtel, Zinken",
  "words.mechanism":
    "Scharnier, Stiftscharnier, Riegel, Schieberiegel, Schloss, Zahlenschloss, Code, Scheiben",
  "words.living-hinge": "biegen, flexibel, Radius, Biegung, Kurve, rund",
  "words.stretch":
    "verlängern, kürzen, länger, kürzer, Stab, Stecker, Stiel, Tortenstecker",
  "words.keep-slots":
    "skalieren, größer, kleiner, Schlitze, Zapfen, Bausatz, Flugzeug, Materialstärke",
  "words.assemble":
    "zusammenbauen, zusammensetzen, Verbindungen, 3D, Passung, Schlitze, Zinken",
  "words.hinge": "Scharnier, flexibel, Holz biegen",
  "words.puzzle": "Puzzleteile, Legespiel",
  "words.gear": "Zahnrad, Getriebe, Zähne",
  "words.dovetail": "Zinken, Verbindung, Holzverbindung",
  "words.tslot": "Schraube, Mutter, Nut",
  "words.slot": "Schlitz, Riemen, Schraube",
  "words.card": "Klappkarte, Einladung, Karte",
  "words.folding-box": "Karton, Geschenkbox, Verpackung",
  "words.test-grid": "Leistung, Geschwindigkeit, Einstellungen, Test",
  "words.kerf-test": "Kerf, Schnittbreite, Passung, Toleranz",
  "words.apply-kerf":
    "Fuge, Kerf, Schnittbreite, Passung, Toleranz, gemessen, Fingerzinken",
  "words.registration": "Drucken und schneiden, Marken, Kamera",
  "words.icon": "Symbol, Clipart, Herz, Baum",
  "words.template": "Muster, gespeichert, eigene Designs",
  "words.import": "Bild, Foto, Datei, SVG, DXF",
  "words.series": "Namen, Liste, personalisieren, Serie, CSV",
  "words.stamp": "Stempel, Gummistempel, gespiegelt",
  "words.inlay": "Einlage, Einlegearbeit, Tasche",
  "words.split":
    "zu groß, größer als das Bett, zerschneiden, aufteilen, Naht, Verbindung, Puzzle, Schwalbenschwanz, Schild, Platte",
  "words.sticker": "Aufkleber, Etikett, drucken und schneiden",
  "words.weeding": "Folie, Plotter, entgittern",
  "words.letters-stencil": "Schablone, Stege, Inseln",
  "words.letters-weld": "verschweißen, Schreibschrift, Buchstaben",
  "words.dimension": "Maße, Bemaßung, Maßlinien",
  "words.fits": "auffüllen, Kopien, wie viele passen",
  "words.nest": "verschachteln, anordnen, platzieren, packen, Teile",
  "words.repeat-grid": "Array, Raster, Gitter, Kopien, Reihen, Spalten",
  "words.repeat-circle": "kreisförmig, rundherum, Kopien",
  "words.follow": "anheften, an Seite",
  "words.centre": "mittig, Mitte, zentrieren",
  "words.align": "ausrichten, bündig, verteilen",
  "words.space": "Abstand, Lücke, verteilen",
  "words.order": "Reihenfolge, nach vorne, nach hinten",
  "words.flip": "spiegeln, umdrehen",
  "words.contour": "Versatz, Kontur, Umriss, Rand",
  "words.round": "Ecken abrunden, Radius, Rundung",
  "words.along": "Text auf Pfad, Kurve, Bogen, biegen",
  "words.outline-stroke": "Kontur umwandeln, Linie zu Fläche",
  "words.boolean": "kombinieren, zusammenfügen, ausschneiden",
  "words.edit-points": "Knoten, Punkte",
  "words.join": "Pfad schließen, verbinden",
  "words.exact": "Kreis, rund, gerade, Ring, oval, begradigen, Balken",
  "words.nameInDesign":
    "Familienname, Nachname, Schriftzug, Schild, tauschen, ändern, Vorlage",
  "words.namesList":
    "Namen, Liste, mehrere, CSV, Tabelle, Kuchenstecker, Kugel, Schild, Bestellungen",
  "words.engrave": "Rastern, Dithering, Graustufen",
  "words.vectorize": "Vektor, vektorisieren, nachzeichnen",
  "words.layered": "Schichten, stapeln, 3D",
  "words.background": "freistellen, transparent",
  "words.depth": "Tiefenkarte, Relief, 3D",
  "words.crop": "beschneiden, zuschneiden",
  "words.work": "Prozess, ausschneiden, Laser, Bearbeitung",
  "words.workValues": "Leistung, Tempo, Geschwindigkeit, Material",
  "words.helper": "Hilfslinie, Konstruktion",
  "words.reserved": "freihalten, Klemme, aussparen",
  "words.cut-order": "Reihenfolge, optimieren",
  "words.devices": "Laser, Gerät, Maschine, Kamera",
  "words.materials": "Material, Bibliothek, Holz, Acryl",
  "words.solidcraft":
    "3D, SolidCraft, CAD, Zusammenbau, zusammenbauen, Modell, Scharnier, Mechanik",
  "words.model3d":
    "3D, Modell, drehen, Explosionsansicht, auseinander, Zusammenbau",
  "words.crystal3d":
    "Kristall, K9, Glas, innen, Innengravur, 3D-Gravur, Punktwolke, PLY, 3D, UV",
  "words.prepare-order": "Bestellung, CSV, Platten, Menge",
  "words.quote":
    "Preis, Kosten, verlangen, Kalkulation, Schätzung, Rechnung, Umsatzsteuer",
  "words.duplicate": "kopieren, verdoppeln",
  "words.delete": "entfernen, löschen",
  "words.refer": "Chat, Verweis",
  "words.tool": "zeichnen",
  "words.zoom": "zoomen, einpassen",
  "words.material-view": "Vorschau, Materialansicht",
  "words.live-view": "Livebild, Kamera, Video, Stream, Live",
  "words.bed-photo":
    "Foto, Scan, Kamera, Hintergrund, Bett, Materialerkennung, Material, Bereich, ausblenden, entfernen",
  "words.export": "SVG, DXF, PNG",
  "words.xtool": "xTool Studio, XCS",
  "words.phone": "Smartphone, Telefon, Foto",
  "words.dictate": "Sprache, Spracheingabe, Mikrofon, sprechen, Diktat",
  "words.chatFind": "finden, suchen, Suche, Chat, Nachricht, springen",
  "words.chatMedia":
    "Galerie, Bilder, Fotos, PDF, Anleitung, Downloads, Dateien, Chat",
  "words.settings": "Optionen, Einstellungen",
  "words.shortcuts": "Tasten, Tastenkürzel",
  "words.report-problem": "Fehler, Hilfe",
  "add.codes": "Codes & Text",
  "add.build": "Konstruktion",
  "add.test": "Testen",
  "add.insert": "Einfügen",
  "quick.vector": "In Vektor umwandeln",
  "quick.vector.prompt": "Mach aus diesem Bild einen Vektor.",
  "quick.vectorCut": "Vektor zum Schneiden",
  "quick.vectorCut.prompt": "Mach aus diesem Bild einen Vektor zum Schneiden.",
  "quick.background": "Hintergrund entfernen",
  "quick.background.prompt": "Entferne den Hintergrund dieses Bildes.",
  "quick.engrave": "Für Gravur optimieren",
  "quick.engrave.prompt":
    "Optimiere dieses Bild für die Gravur auf dem Material der Ebenen.",
  "quick.cartoon": "Als Cartoon",
  "quick.cartoon.prompt":
    "Mach aus diesem Bild einen Cartoon mit klaren Umrissen und setze ihn an seine Stelle.",
  "quick.sticker": "Sticker daraus",
  "quick.sticker.prompt":
    "Mach aus diesem Bild einen Sticker: Hintergrund weg, Schnittkontur drumherum und Passermarken.",
  "quick.arc": "Text biegen",
  "quick.arc.prompt":
    "Biege diesen Text in einen Bogen, der zur Zeichnung passt.",
  "quick.series": "Serie aus Namen",
  "quick.series.prompt":
    "Mach aus diesem Entwurf eine Serie für eine Namensliste; frag mich nach den Namen.",
  "quick.font": "Passende Schrift",
  "quick.font.prompt":
    "Wähle eine Schrift, die zu diesem Text und der Zeichnung passt, und setze sie.",
  "quick.round": "Ecken abrunden",
  "quick.round.prompt": "Runde die Ecken dieser Form um 2 mm ab.",
  "quick.split": "In Stücke teilen",
  "quick.split.prompt":
    "Ein Teil passt nicht auf meine Maschine: Teile es in Stücke, die zusammenpassen, mit den Nähten dort, wo sie am wenigsten stören.",
  "quick.contour": "Kontur 2 mm außen",
  "quick.contour.prompt":
    "Füge eine Kontur 2 mm außerhalb dieser Form hinzu, zum Schneiden.",
  "quick.dimensions": "Bemaßen",
  "quick.dimensions.prompt": "Bemaße das.",
  "quick.distribute": "Gleichmäßig verteilen",
  "quick.distribute.prompt":
    "Verteile diese Objekte gleichmäßig und richte sie aus.",
  "quick.union": "Vereinen",
  "quick.union.prompt": "Vereine diese Formen zu einer.",
  "quick.nest": "Verschachteln",
  "quick.nest.prompt": "Verschachtle diese Teile eng auf der Arbeitsfläche.",
  "quick.check": "Für den Laser prüfen",
  "quick.check.prompt":
    "Prüfe die Zeichnung für den Laser und behebe, was falsch ist.",
  "quick.mirror": "Spiegeln (von hinten graviert)",
  "quick.mirror.prompt": "Spiegeln, es wird von hinten graviert.",
  "quick.nestAll": "Auf der Platte verschachteln",
  "quick.nestAll.prompt": "Verschachtle alle Teile eng auf der Arbeitsfläche.",
  "quick.price": "Preis für 10 Stück",
  "quick.price.prompt": "Was kostet das bei 10 Stück?",
  "start.title": "Was möchtest du machen?",
  "start.chat":
    "Beschreib es im Chat, und er zeichnet es auf die Arbeitsfläche",
  "start.withChat": "Mit dem Chat",
  "start.material": "Was liegt im Laser?",
  "start.materialNone": "Später wählen",
  "start.atOnce": "Sofort, ohne Chat",
  "start.recipes": "Deine Rezepte",
  "start.recent": "Zuletzt geöffnet",
  "start.sample": "Beispielprojekt öffnen",
  "start.blank": "Leer beginnen",
  "start.idea.plate": "Namensschild",
  "start.idea.plate.hint": "Graviert, mit Ornament",
  "start.idea.plate.prompt":
    "Zeichne ein Namensschild von 200 × 80 mm mit abgerundeten Ecken, einem Blätterrahmen und dem Namen „Familie Muster“ in der Mitte, zum Gravieren, mit der Außenkontur zum Schneiden.",
  "start.idea.coaster": "Untersetzer",
  "start.idea.coaster.hint": "Ein Set aus vier, gemustert",
  "start.idea.coaster.prompt":
    "Mach ein Set aus vier runden Untersetzern von 95 mm, jeder mit einem eigenen geometrischen Muster zum Gravieren, verschachtelt auf der Arbeitsfläche.",
  "start.idea.sticker": "Sticker aus Foto",
  "start.idea.sticker.hint": "Erst ein Foto wählen",
  "start.idea.sticker.prompt":
    "Mach aus diesem Foto einen Sticker: Hintergrund weg, Schnittkontur 2 mm drumherum und Passermarken.",
  "start.idea.series": "Schlüsselanhänger",
  "start.idea.series.hint": "Einer pro Name",
  "start.idea.series.prompt":
    "Entwirf einen Schlüsselanhänger mit Namen und Loch und mach daraus eine Serie für Namen, nach denen du mich fragst.",
  "start.idea.organizer": "Schubladeneinsatz",
  "start.idea.organizer.hint": "Bretter mit Zinken",
  "start.idea.organizer.prompt":
    "Ein Schubladeneinsatz von 300 × 200 × 50 mm außen aus meinem Material: vorn ein langes Fach für Stifte, dahinter vier kleinere, die Bretter mit Fingerzinken und auf der Arbeitsfläche verschachtelt.",
  "start.idea.ornament": "Weihnachtsschmuck",
  "start.idea.ornament.hint": "Filigran, zum Aufhängen",
  "start.idea.ornament.prompt":
    "Zeichne einen filigranen Weihnachtsstern von 90 mm zum Ausschneiden aus Sperrholz, mit Loch zum Aufhängen und einer kleinen gravierten Jahreszahl in der Mitte.",
  "recipe.save": "Als Rezept speichern",
  "recipe.title": "Rezept speichern",
  "recipe.name": "Name",
  "recipe.following": "Mit den Nachrichten danach",
  "recipe.hint":
    "Wörter in geschweiften Klammern, etwa {Name}, werden bei jedem Ausführen abgefragt.",
  "recipe.cancel": "Abbrechen",
  "recipe.saveButton": "Speichern",
  "recipe.run": "Rezept ausführen",
  "recipe.values": "Werte des Rezepts",
  "recipe.delete": "Rezept {name} löschen",
  "recipe.deleteDetail": "Seine Nachrichten werden endgültig gelöscht.",
  "recipe.saved": "Rezept „{name}“ gespeichert.",
  "recipe.stopped":
    "Das Rezept endet hier, da seine letzte Nachricht nicht zu Ende kam. Nicht gesendete Nachrichten: {count}.",
  "chat.review":
    "Die Prüfung von Promptline fand {count} {count:neues Problem; der Assistent behebt es oder lässt es, wenn es so gewollt ist|neue Probleme; der Assistent behebt sie oder lässt, was so gewollt ist}.",
  "settings.webAccess": "Assistent nutzt das Internet",
  "settings.webAccess.hint":
    "Er sucht im Internet und liest Seiten, wenn du ihn darum bittest oder wenn eine Angabe über den Entwurf entscheidet. Nie in deinem Heimnetz",
  "takes.webAccess": "Erlaubt ist an oder aus.",
  "settings.selfCheck": "Assistent prüft seine Arbeit",
  "settings.selfCheck.hint":
    "Nach einem Zug, der die Zeichnung geändert hat, prüft Promptline sie für die Maschine und lässt den Assistenten neue Probleme einmal beheben.",
  "takes.selfCheck": "Erlaubt ist an oder aus.",
  "settings.limitResume": "Nach einem Limit weitermachen",
  "settings.limitResume.hint":
    "Hält das 5-Stunden- oder das Wochenlimit deines Plans eine Aufgabe an, macht der Chat von selbst damit weiter, sobald das Limit neu beginnt, mit einem Countdown, den du abbrechen kannst.",
  "takes.limitResume": "Erlaubt ist an oder aus.",
  "settings.limitSwitch": "Am Limit den Agenten wechseln",
  "settings.limitSwitch.hint":
    "Hält ein Limit eine Aufgabe an, übernimmt sofort der andere Agent, wenn er eingerichtet ist und noch Kontingent hat: Claude Code für Codex oder Codex für Claude Code.",
  "takes.limitSwitch": "Erlaubt ist an oder aus.",
  "takes.codexModel": "Erlaubt ist ein Modell von Codex.",
  "takes.pictureModel":
    "Erlaubt ist ChatGPT, die OpenAI-API, Nano Banana 3 oder Pro, Nano Banana oder GPT Image über OpenRouter oder keines.",
  "takes.pictureBudget":
    "Erlaubt ist ein Betrag von 0 bis 10000 Dollar oder nichts.",
  "settings.pictureBudget": "Monatsbudget für Bilder",
  "takes.pictureStyle": "Erlaubt ist ein Stil der Liste oder keiner.",
  "takes.pictureClear": "Erlaubt ist an oder aus.",
  "takes.chatEffort": "Erlaubt ist schnell, ausgewogen oder gründlich.",
  "settings.chatEffort": "Chattempo",
  "chat.effort":
    "Tempo des Chats: wie lange das Modell vor jedem Schritt nachdenkt",
  "chat.effortLow": "Schnell",
  "chat.effortMedium": "Ausgewogen",
  "chat.effortHigh": "Gründlich",
  "settings.chatAgent": "Chatmodell",
  "settings.codexModel": "Modell von ChatGPT",
  "settings.pictureModel": "Bildmodell",
  "settings.pictureStyle": "Bildstil",
  "settings.pictureClear": "Bilder ohne Hintergrund",
  "chat.model": "Chatmodell",
  "chat.pictureModel": "Bildmodell",
  "chat.claude": "Claude",
  "chat.chatgpt": "ChatGPT",
  "chat.claudeDefault": "Claude · Standard",
  "chat.chatgptDefault": "ChatGPT · Standard",
  "chat.noCodex": "ChatGPT · braucht die Codex-App",
  "chat.pictureChatgpt": "ChatGPT · gpt-image-2",
  "chat.pictureOpenai": "OpenAI-API · eigener Schlüssel",
  "chat.pictureOff": "Keine Bilder",
  "chat.pictureNanoBanana3":
    "Nano Banana 3 · eigener Schlüssel · ≈ {price} je Bild",
  "chat.pictureNanoBananaPro":
    "Nano Banana Pro · eigener Schlüssel · ≈ {price} je Bild",
  "chat.pictureOpenRouterNanoBanana3":
    "Nano Banana 3 · OpenRouter · ≈ {price} je Bild",
  "chat.pictureOpenRouterNanoBananaPro":
    "Nano Banana Pro · OpenRouter · ≈ {price} je Bild",
  "chat.pictureOpenRouterGpt": "GPT Image 2.6 · OpenRouter",
  "chat.pictureCredit": "Bei OpenRouter sind noch {left} Guthaben übrig.",
  "chat.pictureJobEstimate": "≈ {cost}",
  "pictures.usd": "{whole},{part} {sign}",
  "pictures.charged": "kostet über deinen Schlüssel",
  "chat.pictureCost":
    "Die Bilder kosteten {cost}; diesen Monat bisher {spent}.",
  "chat.pictureCostBudget":
    "Die Bilder kosteten {cost}; diesen Monat bisher {spent} vom Budget von {budget}.",
  "pictures.budget":
    "Das Monatsbudget für Bilder ist erreicht: {spent} von {budget} ausgegeben. Du kannst es in den Einstellungen unter „Bilder“ erhöhen, sonst beginnt der nächste Monat von vorn.",
  "chat.thinkingCodex": "Codex arbeitet …",
  "chat.noCodexApp":
    "ChatGPT im Chat braucht Codex von OpenAI, angemeldet mit ChatGPT; wähle solange Claude.",
  "atomm.signIn":
    "Promptline – bei Atomm anmelden, um seine Projekte herunterzuladen",
  "pictures.off":
    "Bilder sind im Chat aus; wähle unter dem Chat ein Bildmodell.",
  "takes.mcpPort":
    "Erlaubt ist ein Port von 1024 bis 65535, außer den wenigen, die kein Programm öffnet, etwa 6000.",
  "takes.checkForUpdates": "Erlaubt ist an oder aus.",
  "settings.startMachine": "Maschine neuer Dokumente",
  "settings.welcomed": "Einrichtung des ersten Starts erledigt",
  "takes.startMachine": "Erlaubt ist die Kennung einer Maschine, etwa x1.",
  "takes.welcomed": "Erlaubt ist an oder aus.",
  "settings.laser": "Lasermodule des X1",
  "settings.cutModule": "Schneiden mit",
  "settings.scoreModule": "Ritzen mit",
  "settings.engraveModule": "Gravieren mit",
  "settings.engraveModule.hint":
    "Die offene Zeichnung übernimmt ein Modul sofort, mit den Werten ihres Materials dafür, wo Promptline sie kennt; eine Ebene kann im Ebenen-Panel ein anderes wählen.",
  "settings.bedCell": "Zelle des Betts",
  "settings.bedCell.hint":
    "Wie breit eine Zelle deiner Wabe ist oder der Abstand zweier Lamellen, mit dem Lineal gemessen. Die Prüfung nennt dann Teile, die hindurchfallen, und hält sie mit Haltestegen. Leer: Sie sucht nicht danach.",
  "takes.bedCell": "Erlaubt sind 1 bis 200 mm oder nichts.",
  "takes.cutModule": "Erlaubt ist ein Modul des X1, etwa 55@co2.",
  "takes.scoreModule": "Erlaubt ist ein Modul des X1, etwa 55@co2.",
  "takes.engraveModule": "Erlaubt ist ein Modul des X1, etwa 20@blue.",
  "layers.moduleOf": "Das Lasermodul, das {name} bearbeitet",
  "layers.moduleHint":
    "Das Modul des X1, das die Ebene bearbeitet; die Einstellungen wählen eines je Prozess.",
  "layers.unsuitedModule":
    "{module} (laut xTool Studio nicht für dieses Material)",
  "chat.tool.set_laser_modules": "Lasermodule wählen",
  "setup.title": "Willkommen bei Promptline",
  "setup.intro":
    "Alles ist zum Loslegen eingestellt; ändere, was nicht passt. Du findest alles später in den Einstellungen wieder.",
  "setup.step.describe": "Beschreiben",
  "setup.step.describe.hint":
    "Sag im Chat, was du machen möchtest, oder zeichne es selbst.",
  "setup.step.check": "Prüfen",
  "setup.step.check.hint":
    "Promptline sucht, was auf deiner Maschine schiefgehen würde.",
  "setup.step.make": "Herstellen",
  "setup.step.make.hint":
    "In xTool Studio öffnet es sich mit den Einstellungen jeder Ebene.",
  "setup.machine": "Deine Maschine",
  "setup.material": "Material darin",
  "setup.material.hint":
    "Gibt jeder Ebene dieser Zeichnung Leistung und Geschwindigkeit. Jede neue Zeichnung fragt wieder, weil dann ein anderes darin liegen kann.",
  "setup.machine.x1": "Laser",
  "setup.machine.c1": "Schneideplotter",
  "setup.machine.o1": "Drucker, große Platte",
  "setup.machine.o1-small": "Drucker, kleine Platte",
  "setup.machine.o1-rotary": "Drucker, rund um einen Becher",
  "machine.o1": "xTool O1 · große Platte",
  "machine.o1-small": "xTool O1 · kleine Platte",
  "machine.o1-rotary": "xTool O1 · Drehaufsatz",
  "setup.chat": "Der Chat",
  "setup.claude": "Claude Code",
  "setup.claude.checking": "Wird geprüft …",
  "setup.claude.ready": "Bereit",
  "setup.claude.signed-out":
    "Installiert, aber noch nicht mit deinem Abo angemeldet",
  "setup.claude.missing":
    "Noch nicht installiert. Es kommt von Anthropic und braucht ein bezahltes Abo von Claude",
  "setup.claude.outdated":
    "Eine alte Version; dem Chat fehlen damit vielleicht Funktionen",
  "setup.claude.install": "Installieren …",
  "setup.claude.sign-in": "Anmelden …",
  "setup.claude.update": "Aktualisieren …",
  "setup.claude.byHand":
    "Es ging kein Terminal auf. Folge code.claude.com/docs/en/setup und melde dich an mit: claude auth login",
  "setup.waiting":
    "Mach im Terminal weiter, das aufging, und in deinem Browser. Hier steht von selbst Bereit, wenn es so weit ist",
  "setup.codex": "ChatGPT über Codex",
  "setup.codex.checking": "Wird geprüft …",
  "setup.codex.ready": "Bereit",
  "setup.codex.signed-out":
    "Installiert, aber nicht mit deinem ChatGPT angemeldet",
  "setup.codex.install": "So installierst du es",
  "setup.codex.sign-in": "Anmelden …",
  "setup.codex.byHand":
    "Es ging kein Terminal auf. Melde dich im Terminal an mit: codex login",
  "setup.codex.missing":
    "Nicht installiert; optional, für ChatGPT im Chat und für Bilder",
  "setup.chat.hint":
    "Der Chat braucht einen von beiden; Claude Code ist voreingestellt.",
  "setup.device": "Dein X1 oder C1",
  "setup.device.hint":
    "Optional: gekoppelt macht Promptline Fotos vom Bett und misst die Höhe des Materials. Es geht auch ohne.",
  "setup.terminal.install":
    "Promptline startet den Installer von {agent} von seinem Hersteller und danach die Anmeldung in deinem Browser.",
  "setup.terminal.update": "Promptline aktualisiert {agent}.",
  "setup.terminal.signIn":
    "Promptline startet die Anmeldung von {agent}, die in deinem Browser weitergeht.",
  "setup.terminal.failed":
    "{agent} ist nicht da. Lies oben, was schiefging, oder installiere es von Hand: code.claude.com/docs/en/setup",
  "setup.terminal.close":
    "Geh zurück zu Promptline. Enter schließt dieses Fenster.",
  "setup.recheck": "Erneut prüfen",
  "setup.pair": "Gerät koppeln …",
  "setup.start": "Los geht’s",
  "setup.again": "Einrichtung des ersten Starts …",
  "chat.tool.list_materials": "Materialien auflisten",
  "chat.tool.add_material": "Material hinzufügen",
  "chat.tool.update_material": "Material ändern",
  "chat.tool.remove_material": "Material löschen",
  "chat.tool.restore_materials": "Materialien wiederherstellen",
  "chat.tool.save_preset": "Preset speichern",
  "chat.tool.apply_preset": "Preset anwenden",
  "chat.tool.rename_preset": "Preset umbenennen",
  "chat.tool.add_material_sample": "Beispielfoto speichern",
  "materials.menu": "Materialien …",
  "materials.edit": "Materialien bearbeiten …",
  "materials.unknown": "{name} (nicht in der Materialbibliothek)",
  "materials.title": "Materialien",
  "materials.list": "Die Materialien der Bibliothek",
  "materials.new": "Neues Material",
  "materials.newName": "Neues Material",
  "materials.delete": "Löschen",
  "materials.deleted": "Gelöscht von Promptline",
  "materials.bringBack": "{name} zurückholen",
  "materials.restore": "Standard wiederherstellen",
  "materials.restoreAsk": "Die Materialien von Promptline wiederherstellen?",
  "materials.restoreDetail":
    "Gelöschte kommen zurück, geänderte sind wieder wie geliefert, ohne ihre Presets und Beispielfotos. Deine eigenen Materialien bleiben.",
  "materials.deleteAsk": "„{name}“ löschen?",
  "materials.deleteOwn":
    "Seine Presets und Beispielfotos gehen mit. Zeichnungen damit behalten ihre Werte.",
  "materials.deleteBuiltIn":
    "Die Liste unter den Materialien holt es zurück. Zeichnungen damit behalten ihre Werte.",
  "materials.done": "Fertig",
  "materials.name": "Name",
  "materials.thickness": "Dicke",
  "materials.kerf": "Fuge",
  "materials.kerfHint":
    "Die Breite, die der Laser beim Schneiden wegbrennt; Ebenen zum Schneiden übernehmen sie. Leer für keine. Sie gilt für jedes Lasermodul ohne eigene Fuge darunter",
  "materials.kerfs": "Fuge je Lasermodul",
  "materials.kerfsHint":
    "Jedes Modul brennt eine andere Breite weg: Ein Fugentest, den es schneidet, nennt sie. Ein leeres Feld nimmt die Fuge oben, und 0 gleicht nichts aus.",
  "materials.kerfOf": "Die Fuge mit {module} in mm",
  "materials.kerfAsAbove": "wie oben",
  "materials.origin.built-in": "Von Promptline",
  "materials.origin.edited": "Von Promptline, geändert",
  "materials.origin.own": "Eigenes Material",
  "materials.groupOwn": "Eigene Materialien",
  "materials.processHint":
    "Die Standardwerte des Prozesses und deine Presets. Leere Werte: Das Material hat für diesen Prozess keine.",
  "materials.power": "Leistung",
  "materials.speed": "Tempo",
  "materials.passes": "Durchgänge",
  "materials.valueOf": "{value} von {preset}",
  "materials.addPreset": "Preset hinzufügen",
  "materials.newPreset": "Preset {number}",
  "materials.presetName": "Name des Presets",
  "materials.deletePreset": "{name} löschen",
  "materials.samples": "Beispielfotos",
  "materials.samplesHint":
    "Die Erkennung auf einem Foto des Betts vergleicht damit, damit sie dieses Material vorschlägt.",
  "materials.fromBed": "Vom Bettfoto",
  "materials.fromBedHint":
    "Nimmt die Auswahl auf dem Foto des Betts, sonst das darauf gefundene Material, sonst das ganze Foto",
  "materials.noBed": "Mach zuerst ein Foto des Betts mit dem X1",
  "materials.fromFile": "Aus Bilddatei …",
  "materials.fromFileHint":
    "Nimmt die Mitte eines Fotos des Materials, PNG, JPEG oder WebP; eines vom Bett im Licht des X1 sagt am meisten",
  "materials.noSamples": "Noch keine Beispielfotos.",
  "materials.sampleBed": "Bettfoto vom {date}",
  "materials.sampleFile": "Bilddatei vom {date}",
  "materials.deleteSample": "Dieses Beispielfoto löschen",
  "materials.refused.name": "Gib dem Material einen Namen.",
  "materials.refused.thickness": "Die Dicke liegt über 0 und bis 60 mm.",
  "materials.refused.kerf": "Die Fuge ist 0 bis 2 mm breit.",
  "materials.refused.price":
    "Ein Preis ist ein Betrag über 0, und eine Platte hat eine Breite und Höhe von 1 bis 10000 mm.",
  "materials.refused.priceFor":
    "Wähle, wofür der Preis gilt: für eine Platte, einen m² oder ein Stück.",
  "materials.price": "Preis",
  "materials.priceHint":
    "Was du dafür zahlst, womit das Angebot rechnet: eine Platte ihrer Größe, ein m² oder ein Stück wie ein Rohling.",
  "materials.pricePer.none": "Kein Preis",
  "materials.pricePer.sheet": "Je Platte",
  "materials.pricePer.m2": "Je m²",
  "materials.pricePer.piece": "Je Stück",
  "materials.priceSheet": "Platte",
  "materials.priceFor": "Wofür der Preis gilt",
  "materials.priceWidth": "Breite der Platte",
  "materials.priceHeight": "Höhe der Platte",
  "materials.refused.presetName":
    "Gib jedem Preset eines Prozesses einen eigenen Namen, nicht „Standard“.",
  "presets.of": "Preset von {name}",
  "presets.hint":
    "Die Werte des Materials für diesen Prozess und deine eigenen Presets: Eine Wahl setzt Leistung, Tempo und Durchgänge",
  "presets.standard": "Standard",
  "presets.custom": "Eigene Werte",
  "presets.save": "Als Preset speichern …",
  "presets.rename": "„{name}“ umbenennen …",
  "presets.delete": "„{name}“ löschen",
  "presets.saveTitle": "Als Preset speichern",
  "presets.renameTitle": "Preset umbenennen",
  "presets.saveDetail": "{material} · {process}: {values}",
  "presets.name": "Name des Presets",
  "presets.placeholder": "Dunkel",
  "presets.saveButton": "Speichern",
  "presets.renameButton": "Umbenennen",
  "presets.deleteAsk": "Preset „{name}“ löschen?",
  "presets.deleteDetail":
    "{material} bietet es für {process} nicht mehr an. Die Ebenen behalten ihre Werte.",
  // Papercraft: ein 3D-Modell, zu Papier aufgefaltet (papercraft-sheet.ts).
  "menu.papercraft": "Papercraft …",
  "add.hint.papercraft":
    "Ein 3D-Modell, aufgefaltet zu Papier zum Schneiden, Falten und Kleben, mit Laschen und Nummern",
  "words.papercraft":
    "Papercraft, Papiermodell, Bastelbogen, Netz, Abwicklung, Low Poly, Pepakura, Origami",
  "papercraft.title": "Papercraft",
  "papercraft.source": "Modell",
  "papercraft.source.shape": "Form",
  "papercraft.source.file": "Datei",
  "papercraft.source.solidcraft": "SolidCraft",
  "papercraft.source.design": "3D-Ansicht",
  "papercraft.shape": "Form",
  "papercraft.shape.box": "Quader",
  "papercraft.shape.prism": "Prisma",
  "papercraft.shape.pyramid": "Pyramide",
  "papercraft.shape.cylinder": "Zylinder",
  "papercraft.shape.cone": "Kegel",
  "papercraft.shape.icosphere": "Ikosaederkugel",
  "papercraft.shape.ball": "Kugel",
  "papercraft.width": "Breite",
  "papercraft.depth": "Tiefe",
  "papercraft.height": "Höhe",
  "papercraft.diameter": "Durchmesser",
  "papercraft.top": "Oben",
  "papercraft.sides": "Seiten",
  "papercraft.rings": "Ringe",
  "papercraft.detail": "Feinheit",
  "papercraft.file": "Datei",
  "papercraft.choose": "Datei wählen …",
  "papercraft.noFile": "Keine Datei gewählt",
  "papercraft.body": "Körper",
  "papercraft.bodyHint": "Der einzige Körper",
  "papercraft.part": "Teil",
  "papercraft.partHint": "Alle Teile zusammengesetzt",
  "papercraft.machine": "Maschine",
  "papercraft.sheet": "Bogen",
  "papercraft.sheet.mat": "C1-Matte",
  "papercraft.sheet.a4": "A4",
  "papercraft.sheet.a3": "A3",
  "papercraft.sheet.letter": "Letter",
  "papercraft.size": "Größe",
  "papercraft.sizeHint": "Wie das Modell ist",
  "papercraft.fit": "So groß wie der Bogen",
  "papercraft.faces": "Höchstens Flächen",
  "papercraft.facesHint": "300 bei feinen Modellen",
  "papercraft.folds": "Falze",
  "papercraft.folds.score": "Rillen",
  "papercraft.folds.perforate": "Perforieren",
  "papercraft.print": "Druck",
  "papercraft.print.none": "Nichts",
  "papercraft.print.colors": "Farben",
  "papercraft.print.picture": "Bild",
  "papercraft.color": "Farbe",
  "papercraft.tabs": "Klebelaschen",
  "papercraft.numbers": "Nummern",
  "papercraft.hint":
    "Bergfalze sind orange, Talfalze blau; dieselbe Nummer zeigt die Kanten, die zusammengeklebt werden.",
  "papercraft.make": "Auffalten",
  "papercraft.refused": "{field} ist eine Zahl von {least} bis {most}.",
  "papercraft.refusedAbove": "{field} ist eine Zahl über 0, höchstens {most}.",
  "papercraft.made": "{name}: {pieces} mit {seams} auf {sheets}.",
  "papercraft.pieceOne": "1 Teil",
  "papercraft.pieces": "{count} {count:Teil|Teile}",
  "papercraft.seamOne": "1 Klebekante",
  "papercraft.seams": "{count} Klebekanten",
  "papercraft.sheetOne": "1 Bogen",
  "papercraft.sheets": "{count} {count:Bogen|Bögen}",
  "papercraft.onSheet":
    "Es liegt ab Bogen {at}, nach den Bögen, die die Zeichnung schon füllt.",
  "papercraft.simplified":
    "Das Modell wurde von {from} auf {to} Dreiecke vereinfacht.",
  "papercraft.pictureLost":
    "Das Modell hat kein Bild, das Promptline liest: Seine Flächen werden in Farben gedruckt.",
  "papercraft.open":
    "Das Modell ist offen: {count} {count:Kante grenzt|Kanten grenzen} an keine andere Fläche und {count:bekommt|bekommen} keine Lasche.",
  "papercraft.crowded":
    "{count} {count:Lasche fand keinen eigenen Platz und berührt ein anderes Teil: Schneide sie|Laschen fanden keinen eigenen Platz und berühren ein anderes Teil: Schneide sie} von Hand kürzer.",
  "papercraft.stopped":
    "Das Verschachteln wurde beendet: Die Teile liegen in einer Reihe.",
  "papercraft.failed": "Kein Papercraft: {why}",
  "papercraft.why.flat":
    "Das Modell ist flach und ergibt keinen Körper aus Papier.",
  "papercraft.why.few":
    "Das Modell hat zu wenige Flächen für einen Körper aus Papier: Nimm ein anderes oder erlaube mehr Flächen.",
  "papercraft.why.sheet":
    "Eine Fläche des Modells ist größer als der Bogen: Mach das Modell kleiner, wähle „So groß wie der Bogen“ oder nimm einen größeren Bogen.",
  "papercraft.why.empty":
    "Die Datei enthält keine Flächen zum Auffalten: Exportiere das Modell neu, als STL oder 3MF.",
  "papercraft.why.many":
    "Das Modell hat {count} Dreiecke, mehr als die {most}, die Promptline auffaltet: Vereinfache es in dem Programm, aus dem es kommt.",
  "papercraft.why.broken":
    "Die Datei ist beschädigt, weil eine Fläche einen Punkt nennt, den sie nicht hat: Exportiere das Modell neu.",
  "papercraft.why.unread":
    "Promptline kann die Datei nicht lesen: Exportiere das Modell neu, als STL oder 3MF.",
  "papercraft.why.apart":
    "Die Teile sind noch nicht zusammengesetzt: Wähle zuerst „In 3D zusammensetzen“ oder nenne ein Teil.",
  "papercraft.why.noPart":
    "Die Zeichnung hat kein Teil „{name}“: Schreib seinen Namen, wie ihn die Ebenen zeigen.",
  "papercraft.why.sheets":
    "{count} {count:Teil findet|Teile finden} keinen Bogen, weil die Zeichnung keine Platten mehr fasst: Mach das Modell kleiner oder falte es in einem neuen Tab auf.",
  "papercraft.look.title": "Auffalten",
  "papercraft.look.pieces": "{laid} von {of} Teilen gelegt",
  "chat.tool.unfold_model": "3D-Modell zu Papercraft auffalten",
  "papercraft.name.piece": "Teil",
  "papercraft.name.outline": "Umriss",
  "papercraft.name.mountain": "Bergfalze",
  "papercraft.name.valley": "Talfalze",
  "papercraft.name.numbers": "Nummern",
  "papercraft.name.print": "Druck",
  "papercraft.name.cutLayer": "Schneiden",
  "papercraft.name.scoreLayer": "Rillen",
  "papercraft.name.numberLayer": "Nummern",
  "papercraft.name.printLayer": "Druck",
  "papercraft.name.lineLayer": "Linien",
  "papercraft.name.step": "Papercraft von {name} hinzufügen",
  // Ein Bild rund um einen Becher (wrap-sheet.ts).
  "menu.wrapPicture": "Bild rund um den Becher …",
  "add.hint.wrap-picture":
    "Ein neues oder eigenes Bild rund um Tasse oder Glas, ohne sichtbaren Übergang",
  "words.wrap-picture":
    "Tasse, Becher, Glas, Flasche, Rundum, rundherum, umlaufend, nahtlos, Panorama, endlos, Drehaufsatz, Tassendruck",
  "inspector.wrapPicture": "Bild rundherum …",
  "hint.wrapPicture":
    "Macht ein Bild, das ganz um den Becher läuft, ohne dass man sieht, wo es anfängt",
  "chat.wrapPicture": "Rund um den Becher …",
  "wrap.title": "Bild rund um den Becher",
  "wrap.name": "Rundum-Bild",
  "wrap.machine": "Gerät",
  "wrap.measure": "Gemessen",
  "wrap.measure.across": "Quer",
  "wrap.measure.round": "Rundherum, mit Maßband",
  "wrap.wide.across": "Durchmesser",
  "wrap.wide.round": "Umfang",
  "wrap.top": "Oben",
  "wrap.tapers": "An einem Ende schmaler",
  "wrap.bottom": "Unten",
  "wrap.length": "Höhe des Drucks",
  "wrap.handle": "Henkel frei lassen",
  "wrap.gap": "Frei am Henkel",
  "wrap.wideHandle":
    "Der Henkel darf höchstens die Hälfte des Umfangs einnehmen.",
  "wrap.source": "Bild",
  "wrap.source.new": "Neues Bild",
  "wrap.source.own": "Eigenes Bild",
  "wrap.own": "Datei",
  "wrap.noFile": "Noch keine",
  "wrap.noOwn": "Wähle das Bild, dessen Enden verbunden werden.",
  "wrap.prompt": "Was soll es zeigen?",
  "wrap.promptHint":
    "Ein stiller See in der Dämmerung mit einer Hütte, Aquarell, sanfte Farben",
  "wrap.scene": "Was zeigt es? (freiwillig)",
  "wrap.sceneHint":
    "In wenigen Worten, falls das Bildmodell malt, was zwischen den Enden liegt",
  "wrap.noPrompt": "Schreib, was das Bild zeigen soll.",
  "wrap.unread": "Das Bild {name} lässt sich nicht lesen.",
  "wrap.edge": "Oben und unten",
  "wrap.edge.full": "Gerade und voll",
  "wrap.edge.flowing": "Fließend, ohne Kante",
  "wrap.join": "Verbindet die Enden",
  "wrap.join.auto": "Automatisch",
  "wrap.join.here": "Nur dieser Computer",
  "wrap.join.model": "Das Bildmodell",
  "wrap.joinHint":
    "Hier auf dem Computer dauert es eine Sekunde und kostet nichts. Reicht das nicht, malt das Bildmodell, was zwischen den Enden liegt.",
  "wrap.hint":
    "Dauert zwei bis fünf Minuten. Du kannst das Fenster solange schließen: Der Chat zeigt das Bild auch.",
  "wrap.off":
    "Unter dem Chat ist kein Bildmodell gewählt, deshalb werden nur die Enden eigener Bilder verbunden, hier auf dem Computer.",
  "wrap.make": "Bild erzeugen",
  "wrap.joinEnds": "Enden verbinden",
  "wrap.again": "Noch einmal",
  "wrap.stop": "Anhalten",
  "wrap.close": "Schließen",
  "wrap.place": "Auf die Arbeitsfläche",
  "wrap.placed": "Das Bild liegt auf der Arbeitsfläche rund um den Becher.",
  "wrap.notPlaced": "Das Bild ist nicht mehr im Chat.",
  "wrap.cup": "Der Becher mit dem Bild; die Pfeiltasten drehen ihn",
  "wrap.turn": "Um {degrees}° gedreht",
  "wrap.showJoin": "Übergang zeigen",
  "wrap.showHandle": "Henkel zeigen",
  "wrap.showMotif": "Motiv zeigen",
  "wrap.flat":
    "Das Bild zweimal nebeneinander: In der Mitte treffen sich seine Enden",
  "wrap.flatHandle":
    "Das Bild, wie es gedruckt wird, von einer Seite des Henkels zur anderen",
  "wrap.waiting": "Die Vorschau zeigt das Bild, sobald es da ist.",
  "wrap.stage.draw": "Das Bildmodell malt das Bild …",
  "wrap.stage.join": "Die Enden werden hier auf dem Computer verbunden …",
  "wrap.stage.bridge": "Das Bildmodell malt, was zwischen den Enden liegt …",
  "wrap.stage.again":
    "Der Übergang war noch zu sehen: Das Bildmodell malt ihn noch einmal …",
  "wrap.stage.finish": "Das Bild wird an den Becher angepasst …",
  "wrap.failed": "Es gibt kein Bild: {why}",
  "wrap.said.own":
    "Die Enden des Bildes gehen von selbst ineinander über: Man sieht nicht, wo es anfängt.",
  "wrap.said.here":
    "Die Enden des Bildes sind verbunden, hier auf dem Computer: Man sieht nicht, wo es anfängt.",
  "wrap.said.model":
    "Die Enden des Bildes sind verbunden, das Stück dazwischen hat das Bildmodell gemalt: Man sieht nicht, wo es anfängt.",
  "wrap.said.visible":
    "Der Übergang ist noch zu sehen, wenn man ihn sucht. Versuch es noch einmal oder lass das Bildmodell die Enden verbinden.",
  "wrap.said.handle":
    "Das Bild läuft von einer Seite des Henkels zur anderen, das Motiv liegt dem Henkel gegenüber.",
  "wrap.said.shown":
    "Von seiner Höhe bleiben {share} %, weil der Umfang für die Höhe so lang ist.",
  "inspector.joined":
    "Seine Enden sind verbunden, damit es rund um einen Becher läuft",
  // Ein 3D-Modell, zerlegt in flache Teile (flat-sheet.ts).
  "menu.flatParts": "3D-Modell in flache Teile …",
  "add.hint.flat-parts":
    "Ein 3D-Modell aus einer Datei, zerlegt in Bretter oder Schichten für den Laser und in 3D wieder zusammengesetzt",
  "words.flat-parts":
    "3D-Modell, STL, 3MF, OBJ, GLB, STEP, Import, Bretter, Platten, Schichten, Scheiben, zerlegen, Bausatz",
  "flat.title": "3D-Modell in flache Teile",
  "flat.source": "Modell",
  "flat.source.file": "Datei",
  "flat.source.solidcraft": "SolidCraft",
  "flat.fit": "Größe",
  "flat.fit.file": "Wie in der Datei",
  "flat.fit.size": "Nach der längsten Seite",
  "flat.fit.sheet": "Nach seinen Brettern",
  "flat.size": "Längste Seite",
  "flat.sheet": "Dicke des Materials",
  "flat.sheetHint": "Auto",
  "flat.way": "Zerlegen",
  "flat.way.auto": "Bretter, sonst Schichten",
  "flat.way.boards": "Nur Bretter",
  "flat.way.layers": "Nur Schichten",
  "flat.across": "Schichten gestapelt",
  "flat.across.auto": "Mit wenigsten Stufen",
  "flat.across.z": "Nach oben",
  "flat.across.x": "Von links nach rechts",
  "flat.across.y": "Von vorn nach hinten",
  "flat.up": "Oben in der Datei",
  "flat.up.auto": "Nach Format",
  "flat.up.z": "Z",
  "flat.up.y": "Y",
  "flat.up.x": "X",
  "flat.fingers": "Zinken und Zapfen",
  "flat.adapt": "Verbindungen ans Material anpassen",
  "flat.pins": "Löcher für Stifte",
  "flat.pinsHint": "Keine",
  "flat.letters": "Buchstaben auf verdeckten Seiten",
  "flat.letters.auto": "Auf Schichten",
  "flat.letters.all": "Auf allen Teilen",
  "flat.letters.none": "Keine",
  "flat.hint":
    "Die Teile kommen auf die Platten und stehen in der 3D-Ansicht zusammen. Eine STEP-Datei exportierst du vorher als STL oder 3MF.",
  "flat.make": "Zerlegen",
  "flat.made":
    "{name}: {parts} {parts:Teil|Teile} auf {plates} {plates:Platte|Platten}, aus {sheet} mm dickem Material.",
  "flat.rod":
    "{name} ist ein Stab, {wide} mm dick und {long} mm lang: Den kaufst du, der Laser schneidet ihn nicht.",
  "flat.left": "{name} ist kein Brett und bleibt weg.",
  "flat.other": "Platte {at} braucht {thickness} mm dickes Material.",
  "flat.failed": "Das Modell bleibt ganz: {why}",
  "flat.note.corners":
    "{count} {count:Kante|Kanten}, an {count:der|denen} zwei Bretter denselben Platz brauchen, {count:hat|haben} Zinken bekommen.",
  "flat.note.tabs":
    "{count} {count:Kante|Kanten}, mit {count:der|denen} ein Brett an ein anderes stößt, {count:hat|haben} Zapfen bekommen, das andere Brett Schlitze.",
  "flat.note.crossings":
    "{count} {count:Paar|Paare} Bretter, die sich kreuzen, {count:hat|haben} je einen halben Schlitz bekommen.",
  "flat.note.passes":
    "{count} {count:Brett geht|Bretter gehen} durch einen Schlitz eines anderen.",
  "flat.note.resheeted":
    "Das Modell ist für {boards} mm dicke Bretter gezeichnet. Sie sind jetzt {sheet} mm dick; das Modell bleibt so groß.",
  "flat.note.adapted":
    "Das Modell ist für {boards} mm dicke Bretter gezeichnet. Sie sind jetzt {sheet} mm dick und haben neue, passende Zinken und Schlitze; das Modell bleibt so groß.",
  "flat.note.both":
    "Auf beiden Seiten vertieft, graviert wird nur die Laserseite: {names}.",
  "flat.note.slanted":
    "Kanten, die im Modell schräg oder rund sind und die der Laser gerade schneidet: {names}.",
  "flat.note.thickness":
    "Die Bretter des Modells sind {boards} mm dick, das Material {sheet} mm, darum passen ihre Verbindungen nicht: Nimm das Modell {factor}-mal so groß, mit Brettern so dick wie das Material, oder {boards} mm dickes Material.",
  "flat.note.open":
    "{count} {count:Körper|Körpern} des Modells fehlen Flächen: Sieh dir {count:seine|ihre} Teile an, denn eine Kante kann fehlen.",
  "flat.note.small":
    "{count} {count:Teil|Teile} von Schichten, zu klein zum Schneiden, {count:ist|sind} weggeblieben.",
  "flat.note.pins":
    "Die Schichten haben keinen Platz für Stifte, die durch alle gehen.",
  "flat.note.stopped":
    "Das Verschachteln wurde angehalten: Die Teile liegen in einer Reihe.",
  "flat.note.letters":
    "{count} {count:Teil hat|Teile haben} keinen Platz für einen Buchstaben: Leg {count:es|sie} gleich nach dem Schneiden der Reihe nach hin.",
  "flat.why.cloud": "Es ist eine Punktwolke ohne Flächen.",
  "flat.why.boards":
    "Es hat keine Bretter, die so dick wie das Material sein könnten; gib stattdessen seine Größe an.",
  "flat.why.sheet": "Die Dicke des Materials fehlt.",
  "flat.why.layers":
    "{name} braucht {count} Schichten von {sheet} mm, mehr als {most}; mach es kleiner oder nimm dickeres Material.",
  "flat.why.parts":
    "Es ergibt {count} Teile, mehr als {most}; mach es kleiner oder nimm dickeres Material.",
  "flat.why.none":
    "Keiner seiner Körper ist ein Brett; zerlege es in Schichten.",
  "flat.why.large":
    "{name} ist {width} × {height} mm groß, größer als die Platte mit {across} × {down} mm; die längste Seite des Modells darf {size} mm lang sein, jetzt sind es {now} mm.",
  "flat.why.plates":
    "{count} der {all} Teile finden keine Platte; mach es kleiner oder nimm dickeres Material.",
  "flat.name.step": "{name} in flache Teile zerlegen",
  "flat.name.layer": "Schicht",
  "flat.name.cutLayer": "Schneiden",
  "flat.name.engraveLayer": "Gravieren",
  "flat.name.scoreLayer": "Ritzen",
  "flat.name.carved": "Gravur",
  "flat.name.stands": "nächste Schicht",
  "chat.tool.make_flat_parts": "Ein 3D-Modell in flache Teile zerlegen",
  "chat.tool.make_board_kit": "Aus Brettern bauen",
  "marks.layer": "Ausrichtmarken",
  "marks.mark": "Ausrichtmarke",
  "marks.placed":
    "Ausrichtmarken hinzugefügt: Der O1 druckt drei Marken neben das Motiv, weil der X1 oder der C1 seine Schnittlinien nach dem Druck schneidet. Dort findet „An Marken ausrichten“ sie und legt die Schnittlinien auf den Druck.",
  "marks.placedAgain":
    "Die Ausrichtmarken sind mit dem Motiv gewandert: Der O1 druckt sie dort, wo es jetzt liegt.",
  "marks.cannot": "Keine Ausrichtmarken",
  "marks.nothing":
    "Die Platte braucht ein Motiv, das der O1 druckt, und Linien, die danach geschnitten werden, auf einer Schnittebene oder als Kontur eines Stickers.",
  "marks.noRoom":
    "Die Marken passen neben dem Motiv nicht auf die Platte: Rücke es {by} mm weiter nach innen, oder schneide den Druck stattdessen mit „Druck ausschneiden“ aus.",
  "marks.ask": "Marken mit der Nahkamera suchen?",
  "marks.askDetail":
    "Der X1 fährt seinen Laserkopf über die {stops} Marken des Drucks und fotografiert jede aus der Nähe, insgesamt etwa {seconds} s, dann fährt der Kopf zurück. Schließe den Deckel und halte die Hände fern.",
  "marks.go": "Fotos aufnehmen",
  "marks.look.title": "An Marken ausrichten",
  "marks.look.photo": "Nimmt das Foto des Betts auf oder holt den Scan",
  "marks.look.finding": "Sucht die Marken",
  "marks.look.close": "Marke {done} von {of} mit der Nahkamera",
  "marks.aligned":
    "Die Schnittlinien liegen auf dem Druck: um {angle}° gedreht, {x} mm quer und {y} mm nach unten verschoben; die Marken weichen höchstens {error} mm ab, {how}. Lass das Material liegen und öffne dann die Platte in xTool Studio.",
  "marks.how.near": "gefunden mit der Nahkamera",
  "marks.how.far": "nur auf dem Übersichtsfoto gefunden",
  "marks.how.mixed": "teils nur auf dem Übersichtsfoto gefunden",
  "marks.how.scan": "gefunden auf dem Scan des C1",
  "marks.declined":
    "Der Kopf ist nicht gefahren, deshalb zählte nur das Übersichtsfoto: Prüfe die Linien auf dem Foto, bevor du schneidest.",
  "marks.offset":
    "Auf der Zeichenfläche liegt das Design um {x} mm quer und {y} mm nach unten neben dem Druck: der gemessene Versatz zwischen dem O1 und dem {device}, den der Schritt des {device} wieder hinzufügt, damit der Schnitt auf dem Druck landet.",
  "marks.noMarks":
    "Die Zeichnung hat keine Ausrichtmarken, deshalb hat sich nichts bewegt: „Druck ausschneiden“ schneidet stattdessen um das Gedruckte. Die Datei für den O1 bekommt Marken, wenn sein Druck Linien zum Schneiden hat, oder füge sie über + › Ausrichtmarken hinzu.",
  "marks.notCutter":
    "Zeige zuerst die Platte des O1, des X1 oder des C1, deren Druck der X1 oder der C1 nach dem O1 schneidet.",
  "marks.noDevice":
    "Kopple zuerst den {device}, oder lege ein Foto oder einen Scan von ihm unter die Zeichnung.",
  "marks.noPhoto":
    "Unter der gezeigten Platte liegt kein Foto oder Scan des {device}.",
  "marks.missing":
    "Nur {found} der 3 Marken wurden gefunden, und {candidates} {candidates:Stelle sah|Stellen sahen} wie eine aus: Prüfe, dass alle drei auf dem Material liegen, frei und gut beleuchtet, und versuche es erneut. Nichts hat sich bewegt.",
  "marks.several":
    "Die Marken von {count} Motiven wurden gefunden: Wähle das Motiv aus, das ausgerichtet werden soll, und versuche es erneut. Nichts hat sich bewegt.",
  "marks.scale":
    "Die Marken liegen {percent} % weiter auseinander oder näher beieinander als gezeichnet: Der Druck, die Dicke oder das Material passt nicht. Nichts hat sich bewegt.",
  "marks.residual":
    "Die Marken liegen nicht wie gezeichnet: {error} mm Abweichung, mehr als {limit} mm. Nichts hat sich bewegt.",
  "laser.alignMarks": "An Marken ausrichten",
  "laser.tipAlignMarks":
    "Die drei Marken finden, die der O1 gedruckt hat, und die ursprünglichen Schnittlinien auf den Druck legen",
  "laser.alignMarksHint":
    "Ein Druck des O1 mit Marken daneben: Lege ihn so, wie er kommt, auf das Bett des X1 oder die Matte des C1. Am X1 nimmt dies ein Foto des Betts auf, findet die drei Marken darauf und fotografiert dann jede mit der Nahkamera, sobald du den Kopf fahren lässt; am C1 holt es den letzten Scan der Matte. Dann dreht und verschiebt es die eigenen Schnittlinien des Motivs auf den Druck, in einem Schritt, und sagt, wie genau es ist. Fehlt eine Marke oder liegen die Marken nicht wie gezeichnet, bewegt sich nichts.",
  "laser.alignMarksUntried":
    "Nur mit erfundenen Fotos erprobt, noch nicht an einem echten Druck: Prüfe die Schnittlinien auf dem Foto, bevor du schneidest.",
  "laser.aligningMarks": "Sucht die Marken …",
  "menu.alignMarks": "Ausrichtmarken",
  "menu.removeAlignMarks": "Ausrichtmarken entfernen",
  "words.alignMarks":
    "O1, X1, C1, drucken und schneiden, Mehrgeräte, Marken, ausrichten, Passermarken",
  "failure.canvas":
    "Promptline konnte seine Zeichenfläche nicht starten: {reason}",
  "failure.later": "Das hat nicht geklappt: {reason}",
  "failure.close": "Schließen",
  "canvas.renewed":
    "Der Zeichenfläche ging der Speicher aus, sie wurde neu gestartet. Deine Zeichnung ist unverändert.",
  // Die Werkzeuge des C1, ihre Werte, Folie in Farben, Bügelfolie und Anschnitt.
  "check.fill-open":
    "{count} {count:offener Pfad|offene Pfade} auf der Ebene {layer}, deren Werkzeug füllt: Es füllt nur geschlossene Formen.",
  "check.pen-outline":
    "{count} {count:Text|Texte} in einer Konturschrift auf der Ebene {layer}: Das Werkzeug zieht jeden Buchstaben doppelt, um seinen Rand. Nimm eine Einlinienschrift wie Hershey Sans oder ein Werkzeug, das füllt.",
  "check.tool-unlisted":
    "Die Ebene {layer} nimmt ein Werkzeug, das xTool Studio 1.11 für den C1 noch nicht anbietet: Es hält den Auftrag an, bis eine spätere Version es kann.",
  "check.iron-on":
    "Die Ebene {layer} wird auf Stoff gebügelt. Flexfolie und Transferpapier für helle Stoffe gehen gespiegelt an xTool Studio, da sie mit der Vorderseite nach unten aufgelegt werden; Transferpapier für dunkle Stoffe geht wie gezeichnet. Lass Spiegeln in xTool Studio aus, sonst dreht es das Motiv zurück.",
  "check.iron-on-picture":
    "{count} {count:Bild|Bilder} auf der Ebene {layer} aus Transferpapier für helle Stoffe {count:ist kein PNG und lässt|sind kein PNG und lassen} sich darum nicht gespiegelt drucken: Stelle {count:seinen Hintergrund frei, das macht es|ihren Hintergrund frei, das macht sie} zu PNG.",
  "layers.c1ToolOf": "Werkzeug des C1 für {name}",
  "layers.c1ToolHint":
    "Welches Werkzeug des C1 die Ebene bearbeitet, wie xTool Studio es nennt; seine Werte folgen",
  "layers.c1Of": "{setting} von {name}",
  "layers.ironOn": "Aufbügeln",
  "layers.ironOnHint":
    "Ein Material, das auf Stoff gebügelt wird: Flexfolie und Transferpapier für helle Stoffe gehen gespiegelt an xTool Studio, da sie mit der Vorderseite nach unten aufliegen; Papier für dunkle Stoffe wie gezeichnet",
  "layers.ironOn.none": "Nicht aufgebügelt",
  "layers.ironOn.vinyl": "Flexfolie",
  "layers.ironOn.light-paper": "Transferpapier, helle Stoffe",
  "layers.ironOn.dark-paper": "Transferpapier, dunkle Stoffe",
  "c1.tool.fine-cut": "Feinspitzklinge",
  "c1.tool.deep-cut": "Tiefschnittklinge",
  "c1.tool.knife": "Schneidklinge",
  "c1.tool.rotary": "Rotationsklinge",
  "c1.tool.ultrasonic": "Ultraschall-Schneider",
  "c1.tool.ultrasonic-chop": "Ultraschall hacken",
  "c1.tool.ultrasonic-punch": "Ultraschall stanzen",
  "c1.tool.emboss-line": "Prägen, Linie",
  "c1.tool.foil-line": "Heißprägestift, Linie",
  "c1.tool.pen-line": "Stift, Linie",
  "c1.tool.print": "Tinte",
  "c1.tool.emboss-fill": "Prägen, Fläche",
  "c1.tool.foil-fill": "Heißprägestift, Fläche",
  "c1.tool.pen-fill": "Stift, Fläche",
  "c1.pressure": "Druck",
  "c1.speed": "Geschwindigkeit",
  "c1.passes": "Durchgänge",
  "c1.foil": "Folie",
  "c1.tip": "Spitze",
  "c1.temperature": "Temperatur",
  "c1.pen": "Stift",
  "c1.width": "Strichbreite",
  "c1.spacing": "Fülllinienabstand",
  "c1.angle": "Füllwinkel",
  "c1.pattern": "Füllmodus",
  "c1.power": "Ultraschallleistung",
  "c1.effect": "Druckeffekt",
  "c1.bleed": "Anschnitt",
  "c1.foil.gold": "Gold",
  "c1.foil.silver": "Silber",
  "c1.foil.red": "Rot",
  "c1.foil.rose-gold": "Roségold",
  "c1.foil.purple": "Lila",
  "c1.foil.none": "Ohne Folie",
  "c1.tip.bold": "Dicke Spitze",
  "c1.tip.medium": "Mittlere Spitze",
  "c1.tip.fine": "Feine Spitze",
  "c1.pen.black": "Schwarz",
  "c1.pen.red": "Rot",
  "c1.pen.orange": "Orange",
  "c1.pen.yellow": "Gelb",
  "c1.pen.green": "Grün",
  "c1.pen.cyan": "Cyan",
  "c1.pen.blue": "Blau",
  "c1.pen.purple": "Lila",
  "c1.pattern.lines": "Linear",
  "c1.pattern.zigzag": "Rechteckig",
  "c1.pattern.spiral": "Spirale",
  "c1.effect.vivid": "Lebendig",
  "c1.effect.anti-bleed": "Anti-Ausbluten",
  "c1.effect.plain-paper": "Normalpapier",
  "c1.effect.light-transfer": "Transfer auf helle Stoffe",
  "c1.layer.foil": "Folie {foil}",
  "c1.layer.pen": "Stift {pen}",
  "inspector.vinyl": "Folie in Farben …",
  "inspector.vinylHint":
    "Teilt das Motiv nach Farben: ein Bogen Folie je Farbe, jeder ein eigener Auftrag mit denselben Marken, und Entgitterlinien",
  "chat.tool.make_vinyl": "In Folie schneiden",
  "vinyl.title": "In Folie schneiden",
  "vinyl.align": "Farben treffen sich über",
  "vinyl.align.marks": "Passermarken",
  "vinyl.align.frame": "Einen Rahmen",
  "vinyl.align.none": "Nichts",
  "vinyl.weeding": "Entgitterlinien",
  "vinyl.weeding.across": "Quer",
  "vinyl.weeding.down": "Längs",
  "vinyl.weeding.both": "Quer und längs",
  "vinyl.weeding.none": "Keine",
  "vinyl.margin": "Abstand",
  "vinyl.iron": "Bügelfolie (Flexfolie), gespiegelt",
  "vinyl.hint":
    "Jede Farbe kommt auf eine eigene Ebene und Platte, im Halbschnitt: ein Auftrag je Bogen Folie. Heb jede Farbe mit Transferfolie ab und leg ihre Marken auf die der Farbe davor.",
  "vinyl.make": "In Folie schneiden",
  "vinyl.refused": "Der Abstand ist über 0 und höchstens {most} mm.",
  "vinyl.laser":
    "Folie ist PVC, das der Laser des {machine} nie schneiden darf: Es setzt Chlor frei. Stell Platte {plate} zuerst auf den C1 um.",
  "vinyl.printer":
    "Der {machine} druckt und schneidet nichts: Stell Platte {plate} zuerst auf den C1 um.",
  "vinyl.layer": "Folie {color}",
  "vinyl.plate": "Farbe {number}: {color}",
  "vinyl.mark": "Passermarke",
  "vinyl.frame": "Rahmen",
  "words.vinyl":
    "Folie, Farben, Ebenen, Bügelfolie, Flexfolie, Plotter, spiegeln",
  // Die Bügelschablone: ihr Befehl, ihr Blatt, ihre Namen und ihre Anleitung.
  "inspector.ironTemplate": "Bügelschablone …",
  "inspector.ironTemplateHint":
    "Eine Schablone mit einem Fenster für jedes Stück Flexfolie oder Transferpapier, die sie genau an ihren Platz auf ein T-Shirt, eine Tasche, ein Kissen oder eine Kappe legt",
  "chat.tool.add_iron_on_template": "Bügelschablone erstellen",
  "words.ironTemplate":
    "Bügelschablone, Schablone, Bügelbild, Platzierung, T-Shirt, Shirt, Tasche, Kissen, Kappe, Flexfolie, Transfer",
  "ironTemplate.title": "Bügelschablone",
  "ironTemplate.garment": "Für",
  "ironTemplate.garment.tshirt-kids": "Kinder-T-Shirt",
  "ironTemplate.garment.tshirt-adult": "Erwachsenen-T-Shirt",
  "ironTemplate.garment.tote": "Stofftasche",
  "ironTemplate.garment.pillow": "Kissen",
  "ironTemplate.garment.cap": "Kappe",
  "ironTemplate.size": "Größe",
  "ironTemplate.placement": "Stelle",
  "ironTemplate.placement.chest": "Brustmitte",
  "ironTemplate.placement.left-chest": "Linke Brust",
  "ironTemplate.placement.back": "Rücken",
  "ironTemplate.material": "Schablone aus",
  "ironTemplate.material.baking-paper": "Backpapier (C1), bleibt liegen",
  "ironTemplate.material.card": "Karton (C1), für Serien",
  "ironTemplate.material.plywood": "Sperrholz 3 mm (X1), für Serien",
  "ironTemplate.material.acrylic": "Acryl 3 mm (X1), für Serien",
  "ironTemplate.distance": "Abstand zum Kragen",
  "ironTemplate.width": "Breite des Stücks",
  "ironTemplate.clearance": "Spiel um ein Teil",
  "ironTemplate.hint":
    "Eine Schablone je Farbe, in der Reihenfolge des Bügelns, ihre Kante am Kragen und ihre Kerben auf dem Mittelbruch des gefalteten Kleidungsstücks. Jedes Teil fällt nur in sein eigenes Fenster; die Nummern sind ausgeschnitten. Die einseitige Anleitung macht der Chat.",
  "ironTemplate.make": "Schablonen erstellen",
  "ironTemplate.layer": "Bügelschablonen",
  "ironTemplate.name": "Schablone {number}: {color}",
  "ironTemplate.window": "Fenster {number}",
  "ironTemplate.number": "Nummer {number}",
  "ironTemplate.titleName": "Name von {template}",
  "ironTemplate.color.red": "Rot",
  "ironTemplate.color.orange": "Orange",
  "ironTemplate.color.yellow": "Gelb",
  "ironTemplate.color.green": "Grün",
  "ironTemplate.color.turquoise": "Türkis",
  "ironTemplate.color.blue": "Blau",
  "ironTemplate.color.purple": "Lila",
  "ironTemplate.color.pink": "Rosa",
  "ironTemplate.color.brown": "Braun",
  "ironTemplate.color.black": "Schwarz",
  "ironTemplate.color.white": "Weiß",
  "ironTemplate.color.grey": "Grau",
  "ironTemplate.color.gold": "Gold",
  "ironTemplate.color.silver": "Silber",
  "ironTemplate.color.print": "Druck",
  "ironGuide.kind": "Bügelanleitung",
  "ironGuide.crease":
    "Falte es in der Mitte der Länge nach und bügle einen Bruch hinein, dann lege es flach auf.",
  "ironGuide.creaseCap":
    "Finde die Naht in der Mitte vorne an der Kappe und setze die Kappe auf eine feste Unterlage.",
  "ironGuide.lay.neck":
    "Lege Schablone {number} ({color}) auf: ihre runde Kante dicht an den Kragen, ihre Kerben auf den Bruch.",
  "ironGuide.lay.straight":
    "Lege Schablone {number} ({color}) auf: ihre Kante an die obere Kante, ihre Kerben auf den Bruch.",
  "ironGuide.lay.brim":
    "Lege Schablone {number} ({color}) auf: ihre runde Kante am Schirm entlang, ihre Kerbe auf die Naht.",
  "ironGuide.drop.vinyl":
    "Lege jedes Teil in {color} in sein Fenster, die Klebeseite nach unten. Jedes Teil passt nur in sein eigenes Fenster.",
  "ironGuide.drop.light-paper":
    "Lege jedes bedruckte Teil in sein Fenster, die bedruckte Seite nach unten. Jedes Teil passt nur in sein eigenes Fenster, richtig herum.",
  "ironGuide.drop.dark-paper":
    "Zieh jedes bedruckte Teil von seinem Trägerpapier und lege es in sein Fenster, die bedruckte Seite nach oben. Jedes Teil passt nur in sein eigenes Fenster, richtig herum.",
  "ironGuide.pressStays":
    "Lege ein zweites Backpapier über alles und bügle, wie das Material sagt. Die Schablone bleibt liegen.",
  "ironGuide.nextStays": "Lass es abkühlen und nimm beide Backpapiere ab.",
  "ironGuide.nextLifted": "Dann die nächste Farbe:",
  "ironGuide.tack":
    "Lege Backpapier über die Teile und hefte jedes kurz mit der Spitze des Bügeleisens an.",
  "ironGuide.lift":
    "Heb die Schablone vorsichtig ab; die Teile bleiben liegen.",
  "ironGuide.pressAll":
    "Lege Backpapier über alles und bügle alles fest, wie das Material sagt.",
  "ironGuide.doneVinyl":
    "Fertig: Zieh ab, was das Material sagt, warm oder kalt, und viel Freude damit.",
  "ironGuide.donePaper":
    "Fertig: Zieh das Papier ab, wie das Material sagt, warm oder kalt, und viel Freude damit.",
  "folding.text.card": "Name vorne",
  "folding.text.envelope": "Adresse",
  "folding.textFont": "Schrift",
  "folding.textHint.card":
    "In Goldfolie mit dem Heißprägestift des C1, in einer Linie einer Einlinienschrift",
  "folding.textHint.envelope":
    "Mit dem Stift des C1, in einer Linie einer Einlinienschrift",
  "field.bleed": "Anschnitt",
  "hint.bleed":
    "Wie weit der Druck eines Stickers über seinen Schnitt reicht, damit kein weißer Rand bleibt",
  // Der geführte Test der Geräte.
  "deviceTest.menu": "Meine Geräte testen …",
  "deviceTest.title": "Meine Geräte testen",
  "deviceTest.intro":
    "Viele Funktionen liefen noch nie an einem echten Gerät. Hier testest du sie, einen Schritt nach dem anderen. Nichts bewegt sich von selbst: Du erlaubst jede Bewegung vorher, und du startest jeden Job.",
  "deviceTest.count": "{done} von {of} {of:Test|Tests} erledigt",
  "deviceTest.countFailed": "{failed} {failed:ging|gingen} nicht",
  "deviceTest.devices": "Welche Geräte testest du?",
  "deviceTest.paired": "gekoppelt",
  "deviceTest.pair": "{device} koppeln",
  "deviceTest.goOn": "Weitermachen",
  "deviceTest.begin": "Anfangen",
  "deviceTest.allDone": "Alle Tests für diese Geräte sind erledigt.",
  "deviceTest.stage.look": "Nur schauen",
  "deviceTest.stage.move": "Das Gerät bewegt sich",
  "deviceTest.stage.make": "Schneiden, gravieren und drucken",
  "deviceTest.minutes": "etwa {minutes} Min.",
  "deviceTest.state.works": "geht",
  "deviceTest.state.fails": "geht nicht",
  "deviceTest.state.skipped": "übersprungen",
  "deviceTest.state.open": "offen",
  "deviceTest.does.none": "Bei diesem Test bewegt sich nichts.",
  "deviceTest.does.moves":
    "Bei diesem Test bewegt sich das Gerät. Du erlaubst es jedes Mal.",
  "deviceTest.does.makes":
    "Bei diesem Test wird geschnitten, graviert oder gedruckt. Du startest jeden Job selbst.",
  "deviceTest.needs": "Was du brauchst",
  "deviceTest.pass": "So sieht es richtig aus",
  "deviceTest.wrong": "Was schiefgehen kann",
  "deviceTest.marks":
    "Klappt der Test, verschwindet hier „Experimentell“ bei: {marks}.",
  "deviceTest.last": "Letztes Mal: {state}, am {day}, mit Promptline {app}.",
  "deviceTest.start": "Starten",
  "deviceTest.startAgain": "Noch einmal testen",
  "deviceTest.forget": "Ergebnis verwerfen",
  "deviceTest.step": "Schritt {at} von {of}",
  "deviceTest.look": "Schau hin",
  "deviceTest.works": "Geht",
  "deviceTest.fails": "Geht nicht",
  "deviceTest.skip": "Überspringen",
  "deviceTest.next": "Weiter",
  "deviceTest.have": "Ja, weiter",
  "deviceTest.back": "Zurück",
  "deviceTest.list": "Alle Tests",
  "deviceTest.close": "Für jetzt aufhören",
  "deviceTest.note": "Was hast du gesehen? Eine Zeile genügt.",
  "deviceTest.photo": "Foto oder Scan dazu behalten",
  "deviceTest.openDrawing": "Testzeichnung öffnen",
  "deviceTest.noDrawing": "Die Zeichnung dieses Tests liegt nicht vorn.",
  "deviceTest.waits":
    "Promptline arbeitet noch in einer anderen Zeichnung. Die Testzeichnung öffnet sich, sobald das fertig ist.",
  "deviceTest.said": "Promptline sagt",
  "deviceTest.working": "Promptline arbeitet …",
  "deviceTest.values":
    "Die Datei setzt diese Werte. Es sind vorsichtige Startwerte, nicht die von xTool.",
  "deviceTest.drawing": "Test – {name}",
  "deviceTest.copy": "Bericht kopieren",
  "deviceTest.save": "Bericht speichern …",
  "deviceTest.copied": "Der Bericht ist in der Zwischenablage.",
  "deviceTest.saved": "Der Bericht ist gespeichert.",
  "deviceTest.failedHere": "Ging nicht",
  "deviceTest.failedHint": "Bei deinem Test am {day} ging es nicht. {note}",
  "deviceTest.onComputer": "Am Computer: {command}",
  "deviceTest.warn.moves.x1":
    "Gleich fährt der Kopf des X1, vielleicht auch das Bett. Deckel zu. Hände weg. Bleib neben der Maschine.",
  "deviceTest.warn.moves.c1":
    "Gleich bewegt der C1 die Matte. Hände weg von der Matte. Bleib neben der Maschine.",
  "deviceTest.warn.moves.o1":
    "Gleich bewegt sich der O1. Deckel zu. Hände weg von der Platte. Bleib neben der Maschine.",
  "deviceTest.warn.refuses.x1":
    "Hier soll sich nichts bewegen. Halte die Hände trotzdem fern. Bewegt sich der X1 doch, drück Stopp.",
  "deviceTest.warn.refuses.c1":
    "Hier soll sich nichts bewegen. Halte die Hände trotzdem vom C1 fern.",
  "deviceTest.warn.refuses.o1":
    "Hier soll sich nichts bewegen. Halte die Hände trotzdem aus dem O1.",
  "deviceTest.warn.makes.x1":
    "Gleich lasert der X1. Du startest den Job. Lass den Deckel zu. Bleib neben der Maschine, bis er fertig ist.",
  "deviceTest.warn.makes.c1":
    "Gleich schneidet, schreibt oder druckt der C1. Du startest den Job. Hände weg von Messer und Matte. Bleib neben der Maschine, bis er fertig ist.",
  "deviceTest.warn.makes.o1":
    "Gleich druckt der O1. Du startest den Job. Lass den Deckel zu. Bleib neben der Maschine, bis er fertig ist.",
  "deviceTest.report.title": "Test der xTool-Geräte mit Promptline",
  "deviceTest.report.test": "Test",
  "deviceTest.report.device": "Gerät",
  "deviceTest.report.result": "Ergebnis",
  "deviceTest.report.day": "Datum",
  "deviceTest.report.app": "Promptline",
  "deviceTest.report.firmware": "Firmware",
  "deviceTest.report.note": "Gesehen",
  "deviceTest.report.step": "Schritt {at} von {of}",
  "deviceTest.report.said": "Promptline sagte in Schritt {at}",
  "deviceTest.report.failed": "Was nicht ging",
  "deviceTest.report.open": "Noch offen",
  "deviceTest.report.photo":
    "Promptline hat ein Foto oder einen Scan dazu behalten, den der Chat ansehen kann.",
  "deviceTest.report.file": "Test der xTool-Geräte",
  "words.device-test":
    "Test, ausprobieren, experimentell, prüfen, Geräte, X1, C1, O1, Ergebnisse, Anleitung",
  "chat.tool.read_device_tests": "Gerätetests lesen",
};

export const MESSAGES: Record<Locale, Record<MessageKey, string>> = {
  en: EN,
  de: DE,
};

/** The names of the languages, each in its own language, as a choice offers them. */
export const LANGUAGE_NAMES: Record<Locale, string> = {
  en: "English",
  de: "Deutsch",
};

/** The language of the interface: the one of the settings, or the system's, German or English. */
export function resolveLocale(language: Language, system: string): Locale {
  if (language !== "system") {
    return language;
  }
  return system.toLowerCase().startsWith("de") ? "de" : "en";
}

/** A text of the interface in a language, with its values put in. */
export type Text = (
  key: MessageKey,
  values?: Readonly<Record<string, string | number>>,
) => string;

/** Which of its words each language takes for a number: "one" for 1, "other" for the others. */
const PLURALS: Readonly<Record<Locale, Intl.PluralRules>> = {
  en: new Intl.PluralRules("en"),
  de: new Intl.PluralRules("de"),
};

/**
 * A value in a text: {count} is the value, and {count:part lies|parts lie} the words for
 * one and those for any other number, which hold no braces of their own.
 */
const VALUE = /\{(\w+)(?::([^{}|]*)\|([^{}|]*))?\}/g;

/** Whether a language takes its words for one thing for a value; 1.000 is a thousand in German. */
function isOne(locale: Locale, value: string | number | undefined): boolean {
  const number = /^\d+$/.test(String(value)) ? Number(value) : Number.NaN;
  return PLURALS[locale].select(number) === "one";
}

/** The texts of a language. A value that the text doesn't name stays out. */
export function textOf(locale: Locale): Text {
  return (key, values = {}) =>
    MESSAGES[locale][key].replace(
      VALUE,
      (whole, name: string, one?: string, others?: string) =>
        !(name in values)
          ? whole
          : one === undefined || others === undefined
            ? String(values[name])
            : isOne(locale, values[name])
              ? one
              : others,
    );
}

/** A number as the language writes it: with a decimal comma in German. */
export function formatNumber(locale: Locale, value: number | string): string {
  const text = String(value);
  return locale === "de" ? text.replace(".", ",") : text;
}

/** A day and a time of the day as the language writes them, such as 22 Dec 2026, 14:05. */
export function timeText(time: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(time);
}

/** A number as the language of the texts writes it, where only they are at hand. */
export function numberText(text: Text, value: number): string {
  return String(value).replace(".", text("number.point"));
}

/** A plate, counted from 0, as the window and the phone name it: its number, and its name where it has one. */
export function plateTitle(text: Text, at: number, name = ""): string {
  return name
    ? text("plates.named", { at: at + 1, name })
    : text("plates.plate", { at: at + 1 });
}
