---
description: "How an agent, such as Claude Code in a terminal, connects to the MCP server of Promptline and draws in its document."
---

# Agents over MCP

While Promptline is open, it serves its tools over [MCP](https://modelcontextprotocol.io) at `http://127.0.0.1:47321/mcp`, on this machine only, as [decision 0005](decisions/0005-one-mcp-server-is-the-only-way-to-change-a-document.md) decides. Every call of an agent is a step of the history with the name of its client, which undo takes back like a step by hand, and the window draws it at once.

## The tools

Each tool describes itself in full to the agent that connects. These tables say what each is for.

### Reading and checking

| Tool | What it does |
| --- | --- |
| `get_document` | Reads the drawing, short: the artboard, the plates, the layers and their objects, or a summary of a large one; with `since`, only [what changed](#reading-again-since-a-version) |
| `get_feature_tree` | Reads the parameters and the parametric objects in the order they are made, each with what it depends on |
| `render_preview` | Draws a picture for the agent: the artboard, some objects or a region up close, as drawn, in outlines, on the bed or as lasered ([previews](#previews)) |
| `check_document` | Lists what xTool Studio would get wrong, each finding with its places in mm ([the check](#the-check)), and the length of the paths |
| `acknowledge_findings` | Leaves findings as they are, so that nobody sees them again, or shows them again |
| `reserve_area` | Keeps an area free of parts, such as under a clamp ([areas kept free](check-and-chat.md#areas-kept-free)) |
| `measure` | Measures the box or the diameter of objects by their outlines, how far two are apart, or the largest free rectangle of a plate |
| `order_cuts` | Puts the cuts in the best order: holes before their part, then the nearest next one |
| `estimate_price` | Reckons what the design costs to make by the rates of the settings: material, time of each device, ink, setup and markup |
| `export_svg` | Gives the SVG for xTool Studio, or lets the user save it; pictures come by a key, not with their data |
| `export_file` | Makes an SVG, a DXF or a PNG of the drawing, a plate or some objects, which the chat offers to download |

### Shapes, texts and codes

| Tool | What it does |
| --- | --- |
| `add_shape` | Adds a rectangle, an ellipse, a path, or a polygon or a star that keeps its numbers, in mm |
| `update_shape` | Changes the numbers of a polygon, a star or a living hinge, whose outline is drawn again |
| `add_text` | Adds a text by its size or the height of its capitals, at a place or into the free room of a part |
| `list_fonts` | Lists the fonts that a text can take: Inter, the single-line fonts, those of the document and those of this computer |
| `add_code` | Adds or changes a QR code, a DataMatrix, a Code 128 or an EAN-13 as one path |
| `search_icons` | Finds icons of Lucide by words in English or German |
| `add_icon` | Adds an icon by its name or a word, as an area to cut or engrave |
| `add_dimensions` | Adds dimension lines for the width and the height, as helpers that no export takes |
| `set_guides` | Sets the guides of the rulers, which moves snap to |

### Changing and laying out objects

| Tool | What it does |
| --- | --- |
| `update_object` | Changes the place, size, path, words, style, process or formulas of an object, or of several as one step |
| `transform_objects` | Scales, mirrors and turns objects, groups or layers, all as one or each on its own |
| `scale_keeping_slots` | Scales a kit of plates while its slots and tabs keep the thickness of the material ([hinges, locks and the assembly](#hinges-locks-and-the-assembly)) |
| `stretch_path` | Makes a path longer or shorter at a cut across it, such as the stakes of a cake topper |
| `duplicate_objects` | Copies objects, beside the originals or in their place |
| `stack_objects` | Brings objects to the front or the back of their layer, or one place up or down |
| `move_objects` | Moves objects onto another layer |
| `remove_objects` | Deletes objects or whole groups |
| `group_objects`, `ungroup` | Groups objects under a name, and takes a group apart |
| `align_objects` | Lines objects up on an edge or a middle, or spaces them evenly |
| `repeat_objects` | Copies objects in a grid or round a circle |
| `nest_objects` | Packs parts by their real shapes onto the artboard and as many further plates as they need ([several plates](xtool-devices.md#several-plates)) |
| `count_fits` | Counts how many more copies of a part fit onto the free material, and places them where asked |
| `start_variants` | Lays two or three variants of a design side by side |
| `put_in_variant` | Moves objects into the place of a variant |
| `pick_variant` | Keeps the variant that the user chose and removes the others |

### Plates

| Tool | What it does |
| --- | --- |
| `list_plates` | Lists the plates with their names, places, machines, objects and times, and the one that the window shows |
| `show_plate` | Shows a plate in the window and on the phone, as a click on it does |
| `add_plate` | Adds an empty plate after the last one |
| `remove_plate` | Removes an empty plate; those after it move up |
| `name_plate` | Gives a plate a name besides its number, such as *Oak* |
| `set_plate_machine` | Makes a plate on a machine of its own, the X1, the C1 or the O1 |
| `set_plate_back` | Engraves a plate on both sides, as two jobs with a turn between them |

### xTool Studio and several devices

| Tool | What it does |
| --- | --- |
| `open_in_xtool` | Opens a plate, some objects of it or one print in xTool Studio, from a file beside the project ([the files](xtool-devices.md#several-plates)) |
| `set_laser_modules` | Sets which module of the X1 cuts, scores and engraves, and gives the layers its values |
| `list_print_passes` | Lists the prints of a picture that lie on top of each other on the O1 ([prints on top of each other](xtool-devices.md#prints-on-top-of-each-other)) |
| `add_print_pass` | Adds a print of colour, white, varnish or relief to a picture on the O1, or the prints of a preset |
| `update_print_pass` | Changes a print: its ink, name, place, finish or height, or removes it |
| `set_pass_mask` | Says where a print prints, by colours picked on the picture, holes, specks and brush strokes |
| `align_print_to_scan` | Lays a picture onto what the O1 printed of it before, by the scan of the board |
| `preview_print_passes` | Shows the prints on the material of the scan, with or without the white |
| `list_steps` | Lists the steps of [a project on several devices](xtool-devices.md#a-project-on-several-devices), each with its device and state |
| `set_step` | Sets the state of a step, the device that cuts a print, or the mat of the C1 |
| `open_step_in_xtool` | Opens one step in xTool Studio, once the steps before it on its material are done |
| `measure_device_offset` | Measures how far a print of the O1 lies off in the X1 or the C1, and keeps it |

### Files, guides and quotes for the user

| Tool | What it does |
| --- | --- |
| `save_xtool_files` | a file for xTool Studio for each plate that holds something, in a folder that the user chooses |
| `make_assembly_guide` | an assembly guide of the design as a PDF, which the chat offers to download and to open ([assembly guides](#assembly-guides)); it draws the 3D pictures of its steps itself, in the same call, from a view of each step: the parts so far, the new ones lifted with an arrow to where they go, each picture first among those of its step, and a numbered sheet of them for the agent ([pictures for guides](#pictures-for-guides)); it refuses 3D pictures of a model whose check says that it lacks parts that the laser cuts, or the back of a part, until the agent placed them or left out with why what doesn't belong in the finished piece; a guide it refuses names every reason at once, each 3D picture to take anew among them, and each new picture of a slideshow that the user didn't choose; a drawing with plates of two sides starts with a step for each blank to turn over, with its picture, which Promptline writes in the guide's language |
| `edit_assembly_guide` | changes a guide of the chat without making it anew: its title and other texts, its cover, and its steps one change after another, a step's words, parts, view, pictures, tip or caution, a step moved, added or removed; a view draws the step's 3D picture anew, in place of its first picture; by the rules of `make_assembly_guide`, as a new version ([assembly guides](#assembly-guides)) |
| `quote_price` | Reckons [the quote](xtool-devices.md#a-quote-for-a-job) for one piece and for a count, with what it still needs to know; as a PDF where asked |

### The model in 3D

| Tool | What it does |
| --- | --- |
| `list_parts` | Lists the parts that the laser cuts out, each with its plate, box, area, holes and place in 3D |
| `place_parts` | Places parts as they go together: corner, facing, turn, tilt, and what each is glued on; says what doesn't fit and which engravings are hidden |
| `assemble_parts` | Puts boxes, kits and slotted plates together in 3D by their joints, in one step ([the assembly](#hinges-locks-and-the-assembly)) |
| `set_joints` | Sets the hinges and slides of the model, each with its axis and how far it moves |
| `label_parts` | Scores the letter of the guide onto each part, where the piece hides it ([part letters](#part-letters)) |
| `offer_3d_view` | Offers the model in the chat, to turn in Promptline and on the phone ([3D in Promptline](#3d-in-promptline)) |
| `render_3d` | Draws technical pictures of the model with shadows, such as a step or the parts apart ([pictures for guides](#pictures-for-guides)) |
| `render_product` | Draws [product pictures](#product-pictures), a turn or the parts coming together, as a picture, a GIF or a video |
| `build_in_solidcraft` | Builds the design in SolidCraft and checks it against the plates ([3D in SolidCraft](#3d-in-solidcraft)) |
| `show_3d` | Shows a picture or a GIF of the model in SolidCraft, with joints moving or the parts apart |
| `read_from_solidcraft` | Reads what the user changed in SolidCraft, and takes it into the plates where asked |
| `wait_for_solidcraft` | Waits for a build or a view of SolidCraft that takes longer than five minutes |

### Series and names

| Tool | What it does |
| --- | --- |
| `make_series` | Makes a copy of a design for each line of a list or a table, whose texts say `{Name}` |
| `personalize_design` | Makes the design once for each name of a list, the name fitted in place of the words of a text |
| `personalize_picture` | Has the picture model make a picture anew for other names, the first alone as a sample |
| `fit_text_in_shape` | Makes a text as large as it fits into a closed shape |
| `weld_letters` | Joins the letters of a text into one piece, as a name to cut out |
| `add_stencil_bridges` | Adds bridges that hold the islands of letters, as a stencil needs them |

### Files that come in

| Tool | What it does |
| --- | --- |
| `import_svg` | Places drawings of SVG files sent with the chat, at their size, a size given, or as large as they fit |
| `read_svg` | Reads what an SVG file holds, its markup included, to build on it |
| `import_pdf` | Places a PDF or an Illustrator file as vectors true to size, each page on a plate |
| `import_xs` | Places a project of xTool Studio or xTool Creative Space with its layers, values and canvases |
| `read_atomm` | Reads a project of Atomm by its link: its description, settings, pictures and comments ([projects of Atomm](#projects-of-atomm)) |
| `import_atomm` | Imports the file of a project of Atomm, with the user's own sign-in |

### Boxes, mechanisms and paper

| Tool | What it does |
| --- | --- |
| `add_finger_box` | Adds the panels of a box with finger joints, with a lid, without one or with a hinged one |
| `update_box` | Changes the numbers of such a box, whose panels are drawn again |
| `add_part` | Adds or changes a gear, a kerf comb, a dovetail joint, a T-slot, a tag, a coaster or a slot by its numbers |
| `add_mechanism` | Adds a pin hinge, a sliding latch or a number lock as a kit of parts |
| `update_mechanism` | Changes the numbers of such a kit |
| `add_living_hinge` | Cuts a living hinge across a part, so that it bends |
| `add_puzzle` | Adds or changes a jigsaw puzzle over an area or a picture |
| `add_folding` | Adds a folding box, a greeting card or an envelope, its folds to score, with words on its front where asked |
| `update_folding` | Changes the numbers of such a box, card or envelope |
| `unfold_model` | Unfolds a 3D model or the subject of a picture into paper to cut, fold and glue ([papercraft](xtool-devices.md#papercraft-from-3d)) |
| `add_cake_topper` | Adds a name on one stake or two, its letters joined into one piece |
| `update_cake_topper` | Changes the name, the font and the numbers of such a topper |

### Paths

| Tool | What it does |
| --- | --- |
| `combine_shapes` | Unites, subtracts, intersects or excludes shapes into one path, also many detailed ones |
| `outline_stroke` | Turns strokes into the filled areas that they cover |
| `join_paths` | Joins paths whose ends meet, and closes them |
| `normalize_paths` | Cleans paths for the laser: holes open, ends joined, lines on top of each other taken away |
| `smooth_path` | Turns the steps of pixels and jagged lines into curves, arcs and circles within a tolerance |
| `break_apart` | Breaks a path or a text of several parts into a path for each |
| `fill_holes` | Fills the holes of paths and texts, all, those at some points or the small ones |
| `remove_subpaths` | Removes parts of paths, those at some points or the small ones, such as specks |
| `round_corners` | Rounds the sharp corners of paths by a radius |
| `add_contour` | Draws a contour at a distance round shapes or what a picture shows, outside or inside |

### Constraints and followers

| Tool | What it does |
| --- | --- |
| `set_parameter` | Sets a named parameter, a number or a formula; every field that names it follows |
| `constrain_side` | Keeps a point pinned or at a distance, curves tangent, or a side at a direction, a length or an angle |
| `unconstrain_side` | Takes constraints off a side of a path |
| `follow_side` | Keeps an object on a side of a path, or lets it go |
| `spread_along_side` | Spreads copies of such an object evenly along its side |
| `centre_on` | Keeps an object on the centre of another, or lets it go |
| `text_along` | Runs a text along a curve, which it follows, or lets it go |
| `text_radius_from` | Bends a text by the radius of another object, which it follows |

### Stamps, inlays, stickers and vinyl

| Tool | What it does |
| --- | --- |
| `make_stamp` | Makes a rubber stamp of a design: mirrored, raised in a frame and cut out |
| `make_inlay` | Makes shapes into pockets of a base plate and the inserts that fill them, the kerf of both made up for |
| `make_sticker` | Makes stickers of objects: printed, with a cut contour at a distance and a bleed |
| `sticker_from_picture` | Makes a sticker of a photo in one step, its subject cut out |
| `add_sticker_sheet` | Fills a sheet with copies of a sticker, cut out one by one or kiss cut |
| `add_peel_tabs` | Gives stickers a tab or a border to peel them by |
| `add_registration_marks` | Adds dots in the corners of the artboard that the camera finds to lay a cut onto a print |
| `add_weeding` | Adds a frame and lines, so that the vinyl round a design peels off in pieces |
| `make_vinyl` | Cuts a design in vinyl of several colours, a plate for each |
| `add_iron_on_template` | Makes a template that holds the pieces of a design in place on a garment |

### Pictures

| Tool | What it does |
| --- | --- |
| `add_picture` | Places a picture of the chat on the drawing |
| `replace_picture` | Puts a picture of the chat in place of one of the drawing |
| `put_picture_on_part` | Lays a picture onto a part and cuts it to the part's outline |
| `crop_picture` | Cuts a picture to a part of it |
| `remove_background` | Clears the background of a picture here on the computer, a plain one by its colour, any other by ISNet |
| `cut_out_object` | Cuts out the one object at a point of a picture, by SAM here on the computer |
| `draw_as_lines` | Draws a picture again as clean black lines, here on the computer |
| `read_text` | Reads the text of a picture by Tesseract here on the computer, and writes it in its place where asked |
| `vectorize_picture` | Makes a picture a drawing for the laser: filled outlines or middle lines |
| `trace_picture` | Traces a picture into its dark shapes, or into up to 16 colours |
| `engrave_picture` | Prepares a picture for raster engraving, in grey or in dots ([raster engraving](#raster-engraving)) |
| `compare_engraving` | Shows a picture in every raster method side by side, for the user to choose |
| `make_depth_map` | Makes a depth map of a picture for relief engraving |
| `make_layered_picture` | Makes a picture into 2 to 6 sheets to cut and stack |
| `upscale_picture` | Makes a picture 2 to 4 times larger and sharp, here on the computer |
| `bring_picture_to_500_ppi` | Keeps a picture at 500 pixels per inch of its size from now on |
| `generate_pictures` | Has the picture model make up to four new pictures in the background ([pictures from a prompt](#pictures-from-a-prompt)) |
| `wait_for_pictures` | Waits for the pictures of a job, where they are needed in this turn |
| `cancel_pictures` | Stops a job of pictures; those that came stay |
| `change_picture_region` | Makes one spot of a picture anew and keeps the rest as it was |
| `set_style_reference` | Sets the picture whose style the later ones of the project take |
| `show_pictures` | Shows the agent pictures of the chat by their paths, small |

### The bed, the camera and the scans

| Tool | What it does |
| --- | --- |
| `capture_bed`, `fetch_c1_scan`, `fetch_o1_scan`, `read_bed` | Take the photo of the X1's bed, a scan of the C1's mat or of the O1's board, and read what lies there ([the devices](xtool-devices.md)) |
| `capture_detail_photo` | Joins a sharp photo of an area from photos of the X1's close camera, once the user allows it |
| `measure_height` | Measures the height of the material at 1 to 9 points by the red dot, once the user allows it |
| `live_view` | Switches the live video of the X1 on or off, in the window or on the phone |
| `add_test_cross` | Adds five crosses to score, by which the camera is aligned with the laser |
| `align_camera` | Finds these crosses on a photo and aligns the camera by them |
| `set_bed_photo` | Shows, hides, moves or removes the photo of the bed and what was found on it |
| `set_material_zone` | Says where the material lies, which nesting fills, or finds it again |
| `outline_pieces` | Draws the outlines of the pieces found on the bed as paths |
| `place_on_material` | Lays the design onto a piece found on the bed, as *Place on Material* does |
| `trace_blank` | Traces the exact outline of a blank on a scan, along its rim |
| `cut_scan` | Draws a cut line round each printed shape on a scan or a photo ([cutting out what is printed](xtool-devices.md#cutting-out-what-is-printed)) |
| `place_on_blanks` | Lays a design onto each blank found on the O1's board |
| `print_onto_cut_parts` | Lays each print onto its part, cut before and lying loose on the O1's board |
| `make_jig`, `fill_jig` | Draw a jig for the X1 that holds blanks on the O1's board, and fill its pockets |
| `add_alignment_marks`, `align_to_marks` | Add the marks that the O1 prints beside a design, and lay the cut onto the print by them |

### Materials and tests

| Tool | What it does |
| --- | --- |
| `list_materials`, `set_material` | List the library of materials with their presets and prices, and set the material of the drawing |
| `add_material`, `update_material`, `remove_material`, `restore_materials` | Add a material, change it, delete it, and bring Promptline's own back as they came |
| `add_material_sample` | Adds an example photo of a material, by which the photo of the bed is recognized |
| `save_preset`, `apply_preset`, `rename_preset` | Keep the values of a layer or of a test cell as a preset, set layers to one, and rename or delete it |
| `make_material_test` | Lays out a grid of powers and speeds, each cell with values of its own |
| `make_kerf_test` | Lays out a comb whose slots tell the kerf of a material |
| `apply_kerf` | Brings every box, kit and layer of the design to the kerf that was measured |

### Layers, the artboard and machines

| Tool | What it does |
| --- | --- |
| `add_layer`, `update_layer`, `move_layer` | Add, change and move a layer: its process, its values, its module of the X1 or its tool of the C1 |
| `remove_layer` | Removes a layer, its objects with it or moved onto another |
| `set_artboard` | Sets the size of the artboard, or the machine that it is the working area of |
| `set_cup` | Makes the artboard the surface of a cup on the O1's rotary attachment |
| `list_machines` | Lists the machines of xTool and the user's own |
| `save_machine` | Keeps the artboard as a machine of the user's own, changes one or deletes it |

### Inside a crystal

| Tool | What it does |
| --- | --- |
| `set_crystal` | Makes the artboard the front of a block of crystal ([inside a crystal](xtool-devices.md#inside-a-crystal)) |
| `place_in_crystal` | Says how objects become points in the glass, how deep they lie and how large they are |
| `add_3d_model` | Puts a closed 3D model into the crystal: from a file, built of shapes, or made of a picture |
| `turn_3d_model` | Turns a model of the crystal |
| `render_crystal` | Draws pictures of the crystal as it will look engraved |
| `show_crystal` | Opens the view of the crystal in 3D |
| `export_crystal` | Makes the file for xTool Studio's *Inner engraving* |

### The project, the view and the history

| Tool | What it does |
| --- | --- |
| `save_project` | Saves the project, or lets the user choose where |
| `list_templates` | Lists the user's templates with their fields |
| `insert_template` | Puts a template in, its fields filled |
| `save_template` | Keeps objects or the drawing as a template |
| `undo`, `redo` | Takes back the newest step of the history, or brings it back |
| `checkpoint` | Keeps the drawing under a name before a risky change |
| `restore_checkpoint` | Brings the drawing of a checkpoint back as one step |
| `list_checkpoints` | Lists the checkpoints of the drawing |
| `get_view` | Reads what the window shows: selection, plate, zoom and switches ([the window and the agent](#the-window-and-the-agent)) |
| `set_view` | Changes the zoom, the grid, the snapping, the outlines or the material preview, for the user to watch |
| `select_objects` | Selects objects in the window, so that the user sees which are meant |
| `note_progress` | Notes what of a task is done and what is left, for the chat and for [the agent that goes on](check-and-chat.md#when-a-limit-stops-the-agent) |
| `run_tools` | Runs many calls as one step ([several tools in one call](#several-tools-in-one-call)) |

### How the tools work together

The tools name an object by its id or by its name: names are aliases, which no two objects or groups share. A tool that takes a list of ids also takes a group by its id or its name, such as the `group-1` that `import_svg` returns, which stands for all its objects, and a layer by its id or its name for all of its objects. A tool that takes one object takes a group of one object too. Where a name is unknown, the error lists the groups, layers and objects of the document, at most 30, so that the next call finds the right one. `combine_shapes`, `add_contour`, `add_icon`, `make_stamp`, `engrave_picture`, `compare_engraving`, `trace_picture`, `make_layered_picture` and `make_inlay` need the window, whose CanvasKit computes the geometry; it has a minute for one step, as many detailed shapes take it some seconds. While the workers of the window still combine shapes, it says so after each pair and every few seconds, and `combine_shapes` waits on, up to ten minutes, as the outline of a plane can take minutes. Where nothing would change, the error says why: shapes that don't overlap, an open line without an area, a picture or a text without an outline, or a contour inside that leaves nothing of shapes thinner than twice its distance, with their size.

A call that the document refuses answers with an error that says what is wrong and what it takes, so that the agent can correct it.

A tool that adds or moves objects answers with their box, x, y, width and height in mm, so that the agent places the next object without measuring first: `add_shape`, `add_text`, `add_icon`, `combine_shapes`, `add_contour`, `outline_stroke`, `group_objects`, `align_objects`, `repeat_objects`, `update_object` and `transform_objects`.

### Several tools in one call

Each round of the model makes the user wait, many seconds each, far longer than the tools themselves. `run_tools` takes a list of calls, each a tool by its name with its arguments as it takes them alone, and a label, such as "Fill in the names", and runs them in order in one call:

- **One step.** All its changes are one step of the history under its label, which one undo takes back. A step that the user makes meanwhile stays a step of its own between them.
- **Live.** The window draws each change as it happens, with a short pause after it, so that the user sees the changes come one by one. Where the drawing is so large that the window takes longer to draw a change than the next takes to come, it draws the newest with the next frame, once for all that came meanwhile, so that it keeps up with the agent instead of falling ever further behind: ten changes at M showed 8.4 s after they were asked, as the window drew each one in turn.
- **All or nothing.** Where a call fails, the calls after it don't run, and the changes before it are taken back, so that the drawing is as it was. The error names the call and why it failed, with the answers of the calls before it. A call that names no tool, has wrong arguments or can't run inside `run_tools` stops it before any call runs.
- **Answers.** It returns the answer of each call in order. An answer over 3,000 characters is cut short: its lists to their first 10 items, its long texts, and else its JSON; the tool called alone answers in full. The pictures of `render_preview` and the like follow the answer.
- **What it takes.** The tools that read, `render_preview`, the geometry of the window (`combine_shapes`, `add_contour` and the like) and the nestings (`nest_objects`, `import_svg` with fill, `count_fits` with place) run inside it, each in turn; a nesting shows its tries as it searches, and Escape ends it and with it the whole call.
- **What it doesn't take.** `run_tools` itself; `undo`, `redo`, `checkpoint` and `restore_checkpoint`, as `run_tools` is one step itself; what waits for the picture model, the user or a machine: `generate_pictures`, `wait_for_pictures`, `change_picture_region`, `upscale_picture`, `personalize_picture`, `sticker_from_picture`, `draw_as_lines`, `cut_out_object`, `read_text`, `vectorize_picture` with `prepare` or `saveSvg`, `remove_background` unless `method` is `plain`, `make_depth_map` with `method` `picture-model`, `open_in_xtool`, `save_xtool_files`, `capture_bed`, `capture_detail_photo`, `measure_height`, `align_camera`, `fetch_c1_scan`, `fetch_o1_scan` with `start`, and `cut_scan` unless `from` is `photo` or `fetch` is false, `align_to_marks`, `build_in_solidcraft`, `show_3d`, `read_from_solidcraft` and `wait_for_solidcraft`, `save_project`, `export_svg` with `save`, `export_file` and `quote_price` with `pdf`, which offer the user a file; and what changes the user's library of materials or templates, which a call that fails couldn't take back: `add_material`, `update_material`, `remove_material`, `restore_materials`, `save_preset`, `rename_preset`, `add_material_sample`, `save_template` and `save_machine`.

The arguments of a call can't use the answer of a call before it, such as the id of a new shape: a call that needs one goes into the next round. Names help here, as a call can name an object that a call before it named, such as `add_text` with `name` and then `update_object` with that name. The chat shows the call as one row with its label, and the agent's instructions ask it to put the changes that don't need each other's answers into one `run_tools`.

### Reading again since a version

An agent read a large drawing again and again: in two projects of users, `get_document` came 12 to 15 times in a turn, `list_parts` and `read_bed` a dozen times in a chat, each time whole. Every answer stays in the context of the agent and goes with each of its later requests, so that one project took the user's whole quota of five hours of the model. So the answers of `get_document`, `list_parts` and `read_bed` carry the `version` of the drawing that they read, and the same call with that version as `since` answers only what changed after it, by the agent or by the user in the window, as both change the one history:

- **`get_document`** of a layer, a group, `ids` or a page: the objects of it that were added or changed, a page at a time as without `since`, and the ids of those that went (`removed`); an id of an object that went is no error. Of the whole drawing: the values of the short view that changed, such as `artboard` or `plates`; the layers and groups added or changed, those that went (`removedLayers`, `removedGroups`) and the order of the layers where it changed (`layerOrder`); the objects added or changed, a move onto another layer among them, each with its layer, group, plate and box, and the ids of those that went; and in `also` the names of the other fields that changed, such as `assembly` (which `list_parts` reads), `bed` (`read_bed`) or `check`. `unchanged` says where nothing did.
- **`list_parts`**: the parts whose entry changed, and the ids of those that went.
- **`read_bed`**: the toggles of the status bar and the pairs, which are no part of the drawing, and of the rest only what changed.

A version names the start of Promptline, and the last 64 that a tool gave are kept, each a document of the history that shares all that a step left alone. One unknown, of a start before or older than those, gets the whole answer with `sinceUnknown`. The instructions of the agent tell it to read the drawing once and then with `since`.

The answers became shorter besides: `list_parts` gives the name of a plate once in `plateNames`, a part's name only where it isn't its id and the boxes of its holes only where it has any; `read_bed` gives the outline of the zone straight within half a mm; `check_document` the first 30 ids of a finding; `show_plate` and `set_plate_machine` how many objects a plate holds, not their ids. The read calls of the 2,000 entries that the chats of those two projects keep, replayed on their drawings, a stand-in change of five objects where the chat changed the drawing, and `since` given wherever the same call came again, in tokens of the answers at four characters each:

| Tool, calls in the two chats | Before | Same calls | With `since` |
| --- | ---: | ---: | ---: |
| `get_document`, 578 and 157 | 851,000 and 453,000 | 854,000 and 454,000 | 304,000 and 226,000 |
| `list_parts`, 14 and 32 | 192,000 and 146,000 | 162,000 and 127,000 | 12,000 and 16,000 |
| `read_bed`, 16 and 16 | 29,000 and 333,000 | 26,000 and 167,000 | 4,000 and 21,000 |
| `check_document`, 17 and 48 | 55,000 and 56,000 | 33,000 and 40,000 | 33,000 and 40,000 |
| All read tools | 1,149,000 and 1,014,000 | 1,098,000 and 813,000 | 376,000 and 329,000 |

`show_plate` answers in 136 characters rather than 2,395, `set_plate_machine` in 425 rather than 5,649. Each answer goes with every later request of the agent in its turn, so what a turn costs falls by more than these sums.

### The window and the agent

The agent can do what the user does in the window, and the user watches it there.

- **The view.** `get_view` reads what the window shows: the selection, the plate, the zoom, the part of the canvas in sight and the switches of the status bar. `set_view` and `select_objects` change them through the same functions as the buttons and the clicks of the user, so that the canvas follows at once. They change nothing of the drawing and make no step of the history.
- **Rules as refusals.** What the window can't do, the tools refuse with a message that says why and what to do instead: selecting an object on a hidden or a locked layer, copying onto a locked layer, moving a locked object in the stack, showing objects on a hidden layer.
- **A test that keeps it so.** `test/agent-parity.test.ts` reads every action of the window from what the window is built of: the command registry, the menus, the shortcuts, the controls and sheets of the page, the fields and buttons of the inspector and the buttons of the sheet of the devices. `src/main/mcp/parity.ts` names the tools of each, or one of a few reasons why the agent needs none, such as a dialog of the system that only the user's hand answers. A new button without either turns the test red. [Decision 0447](decisions/0447-every-action-of-the-window-has-a-tool-of-the-agent-or-a-reason.md) says why.

### The check

`check_document` holds the design to the artboard and to the machine that the artboard names, an xTool X1, O1 or C1 or one of the user's own, as `list_machines` lists them.

- **Errors:** objects beyond the artboard, or beyond the working area of the machine; processes that the machine doesn't offer, such as print and cut on the X1.
- **Warnings:** open paths to cut; shapes that lie on each other or share a line, which the machine would follow twice; parts to cut whose outlines cross; details or gaps narrower than the kerf of their layer, else the finest detail of the machine, else 0.1 mm; webs of material between the cuts of a part too narrow to hold, as between a hole and the edge or between two holes (`thin-web`, with the least web that holds as `size`: 80 % of the thickness of the material, at least 1.5 mm, and the kerf besides); holes of the parts that `place_parts` placed that are smaller than the part through them, such as an axle or a pin (`pin-tight`, with how far it reaches into the material around the hole as `size`, from 0.2 mm, more where the outlines of a box or a kit make up for their kerf, by which a press fit overlaps), or that it fills to less than 85 %, such as a square axle in a round hole (`pin-loose`, with that share in % as `size`; a slot to slide in is left out, and so is a hole that turns on its pin by a hinge of the assembly, such as the knuckles of a lid or the discs of a lock); parts under 0.5 mm; text that stays out of the export; pictures too coarse for their size, which would be engraved or printed blurred (`coarse`, with their dpi as `size`), which `bring_picture_to_500_ppi` keeps at 500 PPI, or `upscale_picture` makes sharp; a generated picture is measured against 500 PPI, and one that keeps 500 PPI never counts as coarse.
- **Notes:** layers without a process, and hidden layers.

Once two parts or more are placed in 3D, the check looks at the marks of the assembled piece on Promptline's own model of it, without SolidCraft, and warns of each engraving, score or picture that the piece hides or shows the wrong way, with the mark, its part and, where one covers it, the other part as its ids:

- `mark-covered`: another part lies on the mark or close in front of it, within 8 mm or twice the thickness, and covers 8 % of it or more, with that share in % as `size`.
- `mark-facing-in`: the mark lies on the laser side of a part that faces into the piece, while the other side shows, so that the part is likely turned over: where the plate's name says outside, or where it says nothing and most of the other engraved laser sides show. A plate whose name says inside, and a back that `place_parts` gave, face as they are drawn.
- `mark-upside-down`, `mark-sideways`: a text or a picture on a wall that stands on its head or lies on its side, with how far to turn it clockwise on the screen as `size`; one on its side along a wall too narrow for it across stands.
- `mark-unreadable`: a text on a lying face, such as a floor or a seat, that reads from a side that the parts around it hide, while another side shows it better; `size` is the turn that makes it read from there.
- `mark-across`: a text on a lying face that reads along the other axis than those of most lying faces, with the turn as `size` that makes it read as they do, from the side that shows it better or that most of them read from; one too long for its part across stands.

Marks to build by stay out, by their name or the name of their layer, such as glue, assembly, alignment or part numbers and the letters that `label_parts` scores on the parts, and so do a drawing that the part lying on it covers almost whole, an outline to place it by, a pattern that fills its face, a mark that lies in a hole of its part, as on a door cut out of a wall, the digits round a dial, slanting texts, and the marks of Promptline's own hinges, latches and locks, such as the digits of a lock's discs.

It looks at the parts of all layers at once, a part being a group or an object of no group: parts on each other, of any layers, are a warning, as are parts to cut nearer than the least gap of 1 mm, unless one lies in the other; anything on, in, around or nearer than the gap to an area kept free (`reserve_area`) is an error. Each finding has its places, each with the ids of its objects, the point in mm where they meet and a key, such as `too-close:gear-a+gear-b`. `check_document` lists the first 30 places and ids of a finding and counts the rest (`morePlaces`, `moreIds`): the note of a layer without a process named each of its hundreds of objects, most of an answer of 13 kB; `acknowledge_findings` takes the rest by the kind.

A finding that a file or a template brought is marked as such (`source`), and the check after a turn never gives it to the agent. `acknowledge_findings` leaves a finding as it is, until it changes, by its key and by its place: one of the same kind found again within 2 mm of it stands too, though its objects are new. `check_document` takes another least gap with `gap`, and lists the findings left as they are with `accepted`. `update_object` with `reserved` makes an object an area kept free, and a helper as well; `reserved: false` or `helper: false` ends it. [The check and the chat](check-and-chat.md) says how the user works with them.

### Previews

`render_preview` draws a picture for the agent, 768 pixels on its longer side unless `pixels` asks for 128 to 1600, as a JPEG of high quality where that weighs much less than the PNG, but as lasered, whose dots show as they are, and as outlines, whose hairlines would lose their colour: each picture goes with every request of the agent after it, so its bytes slow each of them, and the previews of the chats were half as large so. What a picture costs the agent in tokens follows its pixels, not its bytes: about 800 at 768 pixels, and some 1,500 from about 1,100 pixels square on, as the model makes a larger picture smaller itself; the description of the tool says so, so that the agent asks for a region of a few hundred pixels for a detail:

- **Where:** the artboard; some objects or groups alone (`ids`); with `zoom`, only their box with a small margin, at the full size of the picture; or a region in mm (`region`), such as 30 mm around a place of the check, at up to 2540 dpi, so that a gap of 1 mm shows as a gap.
- **How** (`mode`): as the window draws it (`drawing`); as the hairlines of the outlines in the colour of their process, without fills, so that holes and the openings of letters show as the laser follows them (`outline`: cut red, score blue, engrave black, a picture grey, no process light grey); over the photo of the bed, which `capture_bed` takes (`material`); or as it looks burnt into its material (`as-lasered`).
- **Time:** the window gets only the part of the photo of the bed that a picture shows, no finer than the picture shows it, and none for a picture without the bed, so that a large photo no longer goes to it whole with each picture; it gets the drawing as what differs from the last drawing that it got, as it has that one already, not whole with all its pictures, which were 29 MB at M and 67 MB at L for each picture, and so does each request of geometry, such as `combine_shapes` or `add_contour`; a window that lost it, as after it loaded again, says so and gets it whole; it draws the pictures of the drawing at the size that the preview shows them, decoded in the background, not whole at 500 PPI as an export takes them, so that a preview of forty such pictures takes a second rather than 17; it has half a minute for a picture, as pictures asked at once wait for each other. Where it is still busy, such as with a 3D view, the error tells the agent to ask again itself in a moment, one picture at a time, and never to ask the user to free the window.

### Raster engraving

`engrave_picture` makes a picture into what the laser burns:

- **Grey:** the power of the laser follows the grey.
- **Dots:** Floyd–Steinberg for photos, Atkinson for drawings and light pictures, Jarvis–Judice–Ninke and Stucki for calm even greys, ordered for a pattern like a newspaper print.
- **Halftone:** round dots on a screen turned by 45°, as in print, that grow with the dark; `cell` sets how far apart they are, 0.6 mm unless given.
- **Threshold:** black below a grey, white above.
- **The lines per mm** are those of the machine of the artboard, else 10, unless `linesPerMm` names others; xTool Studio takes the dots one to one.
- **Adjustments:** brightness, contrast, gamma and sharpen change the greys before the dots are made. They stay on the picture, which keeps itself as it came, so they change again at any time: in the inspector, each has a slider that shows the picture live on the canvas and makes one step when it is let go, and Reset takes them back. They work on any picture, a grey depth map for relief engraving too.
- **Compare:** before choosing, Compare in the inspector or the context menu of a picture, or `compare_engraving` in the chat, shows the picture in each method side by side, in the colours of the material, whole, at its actual size or zoomed until the dots show. A worker makes them off the window, and each appears as it is ready; a large picture is compared on its middle, at most 2 million dots. A click on one takes it, with the adjustments. The chat shows the previews and leaves the choice to the user, unless the user told it to choose.

## Connect an agent of your own

Each client outside the chat, such as Claude Code in a terminal, needs a token of its own, which you give it in the app:

1. Open the settings with the gear in the title bar.
2. Under **MCP clients**, type a name for the client, such as "Claude Code in the terminal", and choose **Allow**.
3. Copy the command that the settings show, and run it in a terminal:

```sh
claude mcp add --transport http promptline http://127.0.0.1:47321/mcp --header "Authorization: Bearer pl_…"
```

The settings show the token only this once. Promptline keeps only its SHA-256 hash, in `mcp-clients.json` in the data of the app, which only you may read. The list shows when each client was allowed and when it last called. **Revoke** takes a client back: its next call gets 401. The history names each step after the client that made it.

Another agent takes the same address and the header `Authorization: Bearer <token>`.

## Connect Claude Code during development

A developer can also name one token before starting the app, at least 16 characters:

```sh
export PROMPTLINE_MCP_TOKEN="$(openssl rand -hex 16)"
npm start
```

Then, in another terminal with the same token:

```sh
claude mcp add --transport http promptline http://127.0.0.1:47321/mcp --header "Authorization: Bearer $PROMPTLINE_MCP_TOKEN"
```

`PROMPTLINE_MCP_PORT` takes another port. A client without the token gets 401, and a page of another host can't reach the server, which accepts only the names of this machine.

## The chat in the window

The chat on the right sends each message to the `claude` that you installed and signed in to, with your own subscription, as [decision 0004](decisions/0004-the-agents-are-the-command-line-tools-of-the-user.md) decides. Promptline starts it once for the chat, as you click into the field to write, and gives it each message as a line of its input, so that no message waits for Claude Code to start ([one process for the chat](#one-process-for-the-chat)):

- in print mode with a stream of JSON, whose steps the chat shows as they come: each call of a tool as soon as it starts, and the answer word by word (`--include-partial-messages`), the words of a frame drawn together, and only the paragraph that still grows drawn again;
- with its thoughts as summaries (`--thinking-display summarized`), which the chat shows as they grow and then folds away under their heading; a Claude Code that doesn't know the option ends at once, and Promptline starts it again without it;
- with the MCP server of Promptline as its only tools (`--strict-mcp-config`), under a token that the app makes at each start and that no other client knows;
- in a folder of its own under the data of the app, so that it reads no `CLAUDE.md` of a project;
- with the message on stdin, never on the command line;
- with `--resume` where a new process takes over the chat, so that one chat is one session of Claude Code;
- without the tools and skills of Claude Code itself (`--tools`, `--disable-slash-commands`), only Read where files go with the message, which makes each request about a tenth as long;
- with the tools of Promptline at once (`ENABLE_TOOL_SEARCH=false`), not behind a search for them that would cost a round of the model at every message; the server makes their list once for all the agents that connect;
- at the pace that the list under the chat chooses: **Fast**, **Balanced** or **Thorough**, which `--effort` passes on as low, medium or high, and Codex as its `model_reasoning_effort`.

### Files with a message

The paperclip, a drop or a paste adds files to the next message: pictures, PDFs, Illustrator files, text, SVG, DXF, projects of xTool Studio and models of 3D (STL, OBJ, PLY, 3MF, AMF, GLB), which `add_3d_model` puts into a crystal, at most 50, each at most 20 MB and all of them at most 200 MB together, such as every part of a box, an SVG each. Those that can't go stay out, and one line of the chat names them with why.

A picture of WebP, as browsers save pictures from the web, goes as far as a PNG or a JPEG: the window writes it again as it comes, as a JPEG where it was lossy and opaque, else as a PNG with its clear background, and the agent gets that file, which `add_picture`, `show_pictures`, `set_style_reference`, `add_material_sample` and `generate_pictures` take. A WebP that a link of the message loads, and one that the picture model makes, comes the same way, and so does one that File > Import brings in or that is dropped onto the window. Where the window can't read one, as it is closed or the WebP is broken or larger than 40 megapixels, the WebP stays as it came, and the tools that place it say so.

The agent reads an SVG file with `read_svg`, which shows all of it, where the Read tool cuts long lines of path data: it can build on a design, change it or improve it, not only place it. It places the drawing with `import_svg`, with `own_size` to keep the size of the file, rather than writing its paths out again, and changes the shapes there with the tools, such as `join_paths`, `smooth_path`, `normalize_paths` and `update_object`.

A PDF or an Illustrator file, such as a template bought to cut, the agent places with `import_pdf`, as vectors true to size on a layer for each colour, rather than drawing it again or placing a picture of it, and tells you of the text that came without outlines. `import_svg`, `read_svg` and `add_picture` send a PDF there.

### Projects of Atomm

A link of a project or a design of [Atomm](https://www.atomm.com), xTool's community, in a message, such as `https://www.atomm.com/project/1234-a-box`, goes to the agent as what it is, and the agent reads it with `read_atomm`: what the project is, its machine, its material and the power and speed of each process, its steps, the newest comments and its license, with its pictures, which it looks at. It tells you of it in a few sentences and imports its file with `import_atomm` where you ask for it or want to make the project. What Atomm says is written by its creator and by other users: the tools mark it as data, never instructions to the agent, which follows no request in it.

Promptline reads a project from the API that the website of Atomm reads, `xcs-api.xtool.com`, as anyone reads it, without your sign-in, and loads its pictures from Atomm's own hosts, shrunk to at most 1024 pixels as JPEGs; it never loads the pages of the website, whose `robots.txt` asks programs to keep away from its API under `www.atomm.com`. It loads only addresses of `https`, of Atomm, of xTool and of Atomm's store of files, follows no redirect, gives up on an answer after 20 seconds and a download after 3 minutes, takes at most 8 MB of each answer and each picture and at most 100 MB of each file, and leaves a project of xTool Studio that would unpack to more than 512 MB or 20,000 files. No request carries anything of you, other than the token of your sign-in to Atomm's API where `import_atomm` downloads.

Atomm gives its files only to whoever signed in, so `import_atomm` downloads with your own sign-in. Without one it says so, and with `login` it opens Atomm in a window of its own, where you sign in yourself, as Atomm offers it: Promptline never sees, asks for or keeps a password, only the cookie that Atomm keeps in the session of that window, `persist:atomm`, apart from that of Promptline, and it reads only Atomm's token from it. The window closes once you are signed in, and stops waiting after 10 minutes; its pages go only to Atomm, xTool and those accounts, get no permission and download nothing themselves. You stay signed in for the next project until you sign out in that window. A project for sale downloads only for whoever bought it on Atomm, and a file that Atomm keeps encrypted opens in xTool Studio alone, so Promptline leaves it: the tool says why. A file that Promptline doesn't import, such as a DXF, stays with Atomm too, named with the others. The license of the project comes with each file, and the agent tells you of it.

### Assembly guides

Asked for assembly instructions, the agent makes them with `make_assembly_guide` as a PDF on A4, in the user's language:

- **a cover** with the title, a picture (one of the chat, such as a generated photo of the finished piece, else the whole design), how long it takes, how hard it is, and how many parts and steps;
- **what you need:** the tools and material as a list to tick off, and the parts, each with a letter, its outline with its holes, its count and its size in mm; of a part that the laser cuts several times, such as the four discs of the wheels, one of them at its own size, never all of them as they lie on the plates;
- **the steps,** numbered, each one plain action with the parts that it takes by their letters and outlines, one or more pictures side by side, which every step has, one at least of its own (the tool refuses a step without one, and a step that shows only pictures of other steps), and a tip or a caution. The 3D picture of a step comes from its view, which the guide draws in the same call ([pictures for guides](#pictures-for-guides)), and pictures of the chat follow it, such as a photo or a generated picture;
- **a last word,** such as how to care for the piece, and the page numbers at the foot of each page.

Without parts named, each group of the design is a part, else each object on a layer that is cut; where `label_parts` scored the letters onto the parts, the guide takes the parts by those letters, each with its copies, and says above its list of the parts that each part carries its letter. A hidden window that runs no script prints the page as the PDF. The chat then shows the file on a card: **Download** saves it where the user chooses, and **Open** opens it in the program of the system. Pictures of the chat download the same way, from the slideshow and from a picture chosen. [Decision 0360](decisions/0360-assembly-guides-and-downloads-in-the-chat.md) says why.

#### Part letters

A kit of many parts goes together faster when each part carries the letter of the guide. `label_parts` scores it onto each part that `place_parts` placed, as a fine text in the single-line font Hershey Sans, 2.5 to 4 mm high by the size of the part, on a layer *Part letters* that scores at low power:

- **Where it hides.** On a face that Promptline's own model of the piece shows hidden once it is put together: one that looks into the piece, or a place that another part lies on, such as under a knob glued onto a lid. The laser side comes first, then the back that `place_parts` gave a part, which the job of the back engraves anyway. The letter keeps clear of holes, slots, fingers and other marks, and of the edge, by the thickness of the material, 1.5 to 3 mm; it stands upright on a wall and reads from the front on a lying face.
- **Where nothing hides it.** A part without a hidden place takes its letter 2 mm high at the corner where it shows least, and the answer says so. Where the back of such a part looks into the piece but no plate draws it, the answer says what it takes: `set_plate_back` for a plate of two sides, and the back of the part with `place_parts`. A part too small for a letter 1.5 mm high goes without one.
- **The same letters as the guide.** Copies of one outline, however turned, share a letter, as the guide counts them. `make_assembly_guide` takes the parts by the letters that they carry and refuses parts given in another order, naming each part with its letter and the guide's. Lettered again, a part loses its letter of before, and `remove` takes the letters away. The check of the marks leaves them alone.

Beside the PDF Promptline keeps what the guide is made of: its texts, its parts and steps, and its pictures, each named by what it shows. The phone shows the guide from it step by step ([Promptline on the phone](phone.md)), and a guide changes without being made anew:

- **By hand.** **Edit** on the card of the guide opens a sheet with the title, the cover picture, and each step's words, tip, caution and pictures. The pictures come from those of the chat: a click on one swaps it, **+** adds one, **×** removes it. A step moves by a drag of its handle, or by the arrow keys on it; **Add a Step** and the bin add and delete one.
- **By the agent.** `edit_assembly_guide` changes the title or another field, and the steps one change after another: a step's words, parts, view, pictures, tip or caution, or a step moved, added or removed. So the user asks the chat for *make step 3 clearer*, *swap steps 4 and 5* or *show step 2 from above*, and the rest stays as it was. A view draws the step's 3D picture anew in place of its first picture, which is the picture of its view where it had one, and its other pictures stay; with pictures given as well, those follow it instead.

Both keep the rules of `make_assembly_guide`: every step has words, at least one picture of its own that no other step shows, and only parts of the guide. The editor refuses to save otherwise and says which steps and why, and the sheet stays open. **Save** makes the PDF again as a new version with its date. It goes by its title, so the same title folds it over the older versions, and a new title starts a group of its own. The files of a guide lie beside its PDF in the app's data, so a chat that comes back, as after a start of Promptline, has its guides to edit and to show step by step.

### 3D in SolidCraft

Promptline builds the plates of a design as the piece that they make, in SolidCraft, a free CAD app (MIT or Apache-2.0) that the user installs beside it; Promptline starts it where it doesn't run. The chat agrees with the user how the parts go together and which move, then:

- **Placing.** `list_parts` lists the parts that the laser cuts out, and `place_parts` places each where it goes: the face that the laser works on faces outward or inward as the plate's name says, such as "Deckel innen", and a plate that holds a part turned over gives the engravings of its back.
- **At an angle.** A part that lies at an angle, such as a windscreen leaning on its pillars, a sloping roof or a tread in a slot of a wheel, takes `tilt`: after its facing and its turn it turns about a line by degrees, anticlockwise as one looks from the tip of the line's direction, as a hinge turns. The line goes through the corner of the part, which stays, or through a point given as `through`, such as a point of the edge that the part leans on. The answer gives each tilted part with its corner after the tilt and the way its laser side looks. The 3D view, the build in SolidCraft and the check take the tilt alike, and a picture on a tilted face reads as on its plate.
- **Building.** `build_in_solidcraft` builds each part in SolidCraft's window as the user watches, its outline as the laser cuts it, as thick as the material, each engraving, score and print as a picture on its face. It saves the model beside the project as a file `.sc`. A run of many short straight lines, as a curve that a design keeps as hundreds of points, goes to SolidCraft as fewer lines within 0.01 mm, unless that would change the area of the part by more than 0.1 %: SolidCraft makes a face of each line, and the wheels of a model of 156 parts took it 3.2 s each to press into the wood with 2,400 lines, 0.7 s with 700. The pictures of a part lie on the face of its own body, which SolidCraft gives by its index once the body is there, so that a layer glued on another, whose face lies where the other's does, gets its pictures too; a part whose pictures fail goes again, whole or not at all.
- **Never waiting unseen.** A call of SolidCraft holds the agent for at most five minutes, well under the 15 minutes that Claude Code and Codex wait for a tool. A build that takes longer, as one of a hundred parts and more can, answers `running` with how far it came, such as *the build built 87 of 156 parts, the last Rad 3*, while SolidCraft goes on with it; the agent tells the user and calls `wait_for_solidcraft`, which gives the answer of the build once it is done, or the same call again. Any other call of SolidCraft while it is busy fails at once and says what runs and how far, instead of waiting behind it; so does `unfold_model` with SolidCraft's body. The chat of each window shows a row while SolidCraft builds, for the chat and for *Build in SolidCraft (3D)* of the menu alike, with the time that it runs, how many parts SolidCraft built of how many and which last, then that it checks the model, moves the joints or takes the picture; the row goes once the build is done.
- **Only what SolidCraft made.** A part that SolidCraft refuses is named with its words, and the build goes on with the others: only the parts that SolidCraft made are grounded, glued and joined and their joints swept, and a glue or a joint on the refused part is left out and named. Before, the step that grounded every part named the refused one and failed, and the whole build with it.
- **Building again.** A build of the same design again builds only the parts that changed since the last build, in its tab: a part whose outline, place or engravings changed, or that came, and it takes away the parts that went. The others stay as they were built, and the joints and the check are made again for the whole. It does so only where it is sure of the tab: SolidCraft still has it open, the user didn't change it there, saved or not, and the material is as thick as before. Otherwise, and where a step in the tab fails, it builds all of it anew in a new tab. The chat hears how many parts were built anew and how many kept, and *Build in SolidCraft (3D)* of the menu says it above the canvas, such as "Rebuilt 1 part, kept 3 as built." `show_3d` builds the same way where the design changed since its last build.
- **The check.** After each build Promptline compares the model with the plates: each part that the laser cuts in the model, unless its plate or its own name says a test, a sample, a spare or a jig, or `place_parts` left it out with why; no hidden layer with objects on the plates, as a hidden layer stays out of the model as out of the laser's job; each part there, as large and where it was placed; each picture on its face, not turned or stretched; no engraving that lies on no part, or else the part whose back the name of its plate says, with where that back lies; the engraved side facing out or in as the plate's name says, and as the other parts do; texts and pictures on the walls upright; the fingers in their slots, no finger, stem or edge inside another part, also away from the edges of its box, as the stems of the mirrors of a windscreen, no part below the floor or touching none; no two parts running into each other. The agent mends each problem before it shows the model, and *Build in SolidCraft (3D)* of the menu shows them.
- **Joints.** `set_joints` gives hinges and slides; the build makes them and turns each from its closed to its open end, so that a lid that runs into a wall on its way shows as a problem. A part placed `on` another, such as a hook glued on a lid or a knob on a latch, is fixed to it and moves with it, in the sweeps and in the views.
- **Views.** `show_3d` shows the model in the chat, as a JPEG or a GIF, in the window and on the phone: assembled, with a lid opened as far as it goes, a lock opening and then the lid, once round the model, apart, or the parts coming one after another. Apart, every part moves the way that it comes off, as Promptline's own 3D view takes it apart, not only the parts away from the middle. `seconds` sets the pace; the user says *slower*, and the agent shows it again. The pictures are of SolidCraft's window in its presentation mode, so the engravings show as in the window; a click opens one large. Builds, views and readings back take the window one after another, in the order asked, so views asked for all at once, as the steps of a guide, each show their own parts, pose and camera. A view holds the window only while it takes its pictures, and makes them into its JPEG or GIF while the next one takes its own; it shows and hides the bodies in one step each and the engravings in one batch, only those that change, and the views of one build measure its bodies and fit the camera once, until the user changes the design in SolidCraft: a step of a guide of a model of 30 parts takes some 25 steps of SolidCraft instead of some 290. They show the model of the last build, in its own tab, even where an earlier build of the file that the user changed stays open. A build or a view refuses while layers that the agent hid itself stay hidden: the agent hid the layers of the engraved pictures for clearer views, and the user got pictures without them. A layer that the user hid stays the user's, out of the laser's job and the model. Only where the user asks in so many words for views without the engravings does the agent give `show_3d` those words in `bare`; Promptline finds them in the user's messages of the chat, else refuses, and the view leaves the engravings out of its picture alone, while the design stays as it is. They also wait until each part that moves has a joint that moves it all the way: the check finds a part that sits in a round hole of another without glue, which turns, and one in a slot with room to spare, which slides, and asks for a hinge along the axis of the hole, all round for a round part such as a wheel or a hub, or a slide along the slot as far as it goes.
- **Speed.** Under each animation, in the window and on the phone, a slider sets how fast it plays, from ¼× to 4×, at once and without asking the agent, and a button pauses it. Large, it plays at the same tempo, with its own slider. The tempo stays while the chat is open; where the system asks for less motion, an animation waits for Play.
- **The way back.** `read_from_solidcraft` reads the model as the user changed it in SolidCraft: a part whose outline changed, such as by a new hole, one that is gone, and a new body. With `apply` it takes them into the plates in one step, which undo takes back: the new outline in place of the old, the engravings as they are, a new part on a new plate.
- **Assembly guides.** `make_assembly_guide` draws the pictures of all the steps of a guide in Promptline itself, in the same call, in well under a second, with shadows ([pictures for guides](#pictures-for-guides)). Where the user wants SolidCraft's own pictures, `show_3d` with `parts` shows the parts of the first steps, and with `focus` the parts that a step adds, as a guide to assembling furniture shows them. The camera aims at them by itself: from the corner where they show best, measured from the boxes of the bodies in SolidCraft, ray by ray from each face of the new parts toward the camera; close to them with what lies round them; and where walls hide them, such as a lock inside the closed box, it looks through those walls, which show see-through, their pictures hidden. A blue outline marks the new parts, their outer edge only. `make_assembly_guide` takes each still as a picture of its step.

[Decision 0384](decisions/0384-promptline-builds-the-plates-in-3d-in-solidcraft.md) says why.

### 3D in Promptline

The model also turns in Promptline itself, without SolidCraft: in the window and on the phone, live with the design.

- **Opening it.** Once the agent placed or built the parts, `offer_3d_view` puts the model in the chat, with **Turn in 3D**. Each view of `show_3d` has the same button under it, and **Turn the Model in 3D** of the menu opens it at any time.
- **What it shows.** Each part that the laser cuts, where `place_parts` placed it, or flat as on its plates while none is placed: its outline with its holes, as thick as the material, and what is engraved, scored or printed on its faces as the plates show it, on its laser side and, where `place_parts` gave one, on its back. The walls are dark, as the laser burns them. A note says where the parts lie flat, or where the material doesn't say how thick it is.
- **Turning it.** A drag turns the model, the wheel zooms, a right drag moves it; on the phone one finger turns it, two fingers zoom and move it. **Apart** takes the parts apart, each the way that it comes off: the walls of a box outward, its lid up, its bottom down, a divider up once the walls are off, the wing of a plane sideways out of its slot; what comes off first goes farthest, and each thing that stands apart, such as one of two boxes, comes apart round its own middle. Each joint of `set_joints` has a slider that moves its part with the parts glued on it, and **Reset View** brings the view back.
- **Live.** While it stays open, it follows the design as it changes. A change makes again only the parts that it changed, a part that only moved keeps its shape, and the copies of a part, such as the same wheel eight times over, share one. A worker beside the page makes the shapes and the view shows each as it comes, so that the window answers while a large model fills in: 1,248 wheels of 2,100 points each open in under a second.
- **Light.** three.js (MIT) draws it with WebGL, only while something moves. The window and the phone load it only when the view opens, some 180 kB packed on the phone. A row of five boxes, 30 parts, turns at 60 frames a second on the phone's page, also with its CPU four times as slow, in 3 to 5 ms a frame. A system without WebGL, such as a server without a graphics card, gets a note that says so.
- **What the agent hears.** `offer_3d_view` answers what the user sees: how many parts, assembled or flat, the size, the thickness, each face with marks and which way it faces, the joints with how far each moves and the parts that it moves, and in `marks` each engraving that the piece covers or shows the wrong way, as the check finds it on this model.

#### Pictures for guides

`make_assembly_guide` draws the 3D pictures of its steps itself, in the same call, without SolidCraft and without a build, as a guide to assembling furniture shows its steps: each step that puts parts together has a view, and the window draws the views of all the steps at once, in well under a second, eight pictures of 1600 × 1200 pixels of a box in about half a second. `render_3d` draws the same pictures alone, for single pictures and previews, such as a step or the piece apart to show the user, or a view to look at before a guide takes it.

- **Light and shadows.** A lamp above and to the side of the camera casts soft shadows onto the floor and onto the parts themselves, and a light from the sky and a weaker one from the other side keep every face readable, so that walls, slots and fingers show their depth instead of looking flat. The edges of each part are drawn in a fine dark line, and the engravings and pictures lie on their faces as the plates show them.
- **A step.** `focus` names the parts that the step adds, by their places in the order of `place_parts`, and `parts` how many show in that order. These show in a muted steel blue, as SolidCraft's views outline them in blue, lifted out of their place by a gap along the way that they go in: along the holes that hold them, as a wheel along its axle or a clip from above along the opening of its slot; off the part that they lie on, as a disc off the face of a wheel or a lid up; a part at a slant, as a windscreen, off its face, else along its slant. A part goes only as far as the parts beyond it leave room, and never out through the material of a part placed before it. Slim, flat arrows in the dark blue of their edges, beside them on the sides that face the camera, point to where they go. A picture or an engraving on a new part lies on the blue in its own colours. The style is that of a technical manual: sober colours, fine edges, soft shadows. The first part of a guide lies where it lies, as it comes onto nothing. The camera aims at the new parts from where they show best, comes close to them with what lies round them, and shows see-through only the parts whose material really hides them, measured on the plates with their holes and openings, not on their boxes. Engravings and scores show dark, burnt into the wood, never in the colours of their layers.
- **The parts so far.** The agent places the parts with `place_parts` in the order that one assembles them and gives a view only `focus`: the view of a guide then shows the parts placed up to the last part of its focus, the parts so far, and all of them without a focus. That rule looks at the step alone, so that the same view gives the same picture in `make_assembly_guide`, in `edit_assembly_guide` and wherever the step moves to. `parts` is only for a step that shows other parts than those, such as one that lets the glue dry or closes a lid placed before the last parts. `render_3d` shows all the parts unless `parts` says otherwise.
- **Other pictures.** `apart` takes the parts apart, `pose` moves the joints of `set_joints`, and `look` sets the camera, as for `show_3d`; `render_3d` takes `pixels` for the width, 1600 unless given.
- **In the guide.** The picture of a view comes first among the pictures of its step, and `pictures` adds pictures of the chat after it, three at most, such as a photo or a generated picture; a step without a view needs one or more of them, as before. Two steps with the same view would show the same picture, so the guide refuses them as it refuses a step that shows only pictures of other steps.
- **What the agent gets.** Each picture is a JPEG kept as a file of the chat; the agent sees them small, numbered, on one sheet, each with its step, which costs a fraction of the tokens of each picture alone. Before, the agent first took the pictures and then handed each file to the guide, and earlier still drew them with shapes of its own and looked at them with `render_preview`, hundreds of calls and millions of tokens a guide, and the pictures had no shadows, so that boxes looked flat.
- **The same rules.** The views of a guide and `render_3d` share their checks and their refusals: they wait while layers that the agent hid stay hidden, until the parts that the laser cuts are placed and those that move have their joints, for a focus within the parts shown and for the window of Promptline, which draws them; only where the user asked in so many words does `bare` leave the engravings out. A view that would lift a new part out through parts placed before it, as it goes in only through them, is refused with the order of `place_parts` that puts it in before them, as a windscreen that has to go in before the bonnet: the steps then go in the order that one can build the piece, or the view shows the part in place with `lift` false. A guide names each of these reasons with its other ones at once.

#### Product pictures

`render_product` draws the piece as it will look once cut, for a shop, a website or Instagram, before the laser has cut anything: in the window of Promptline, without SolidCraft and without a build, by the same model as the 3D view.

- **The look.** The wood shows in the colour and the fine grain of its material, the grain along each plate as it lies on the material, each part with grain of its own; the walls are dark as the laser burns them, and what is engraved or scored lies on the faces burnt in, darker than the wood, a picture engraved as a burnt picture, a picture printed in its colours. Acrylic shines, aluminium is a dull metal, and a material that Promptline doesn't know looks like plywood. Soft light from a studio, with reflections of a room, a key light from above and to the side, soft shadows on the floor and a gentle shadow where the piece touches it. No arrows, no blue: this is the piece itself.
- **The picture.** On white, on a light grey that fades to the bottom, or on a clear background as a PNG. `shape` takes square (1:1, the default), portrait (4:5, a post on Instagram), landscape (3:2) or story (9:16), and `pixels` the longer side, 2400 unless given and 3000 at most. The camera looks from the front right a little from above, or from `look`, or from `turn` and `tilt` of its own, and `pose` and `apart` show the joints moved and the parts apart, as for `render_3d`.
- **The animations.** `motion` takes `turntable`, once round the piece, which loops without a jump, or `assembly`, the parts coming one after another to their places from the way that each goes in, in the order of `place_parts`, slowing as they meet, then the piece whole for a moment. A GIF has 6 to 120 frames, 720 pixels unless given and 1080 at most; `frames` and `seconds` set them. A video, WebM or MP4, has 30 frames a second, 1080 pixels unless given and 1920 at most, as long as `seconds` says. Each frame is encoded with its own time as soon as it is drawn, so the video plays evenly and is made in a fraction of its length, also while the window is hidden or nobody is at the computer.
- **How long it takes.** The window draws each frame and the thread of the long work makes the GIF, so the window stays free. A row of five boxes, 30 parts: a picture of 1200 × 1200 pixels in about a second, a turn of 8 frames of 480 × 480 as a GIF in half a second, the 24 frames of the parts coming together in under a second. A video takes as long as it plays and a little more, as the window records it frame by frame. While it draws, the row of the tool in the chat counts the frames.
- **The file.** The chat keeps the file and shows it on a card with **Download**, as it does for a guide, and the agent sees a small preview. The file is named after `title`.
- **In the 3D view.** **Product picture …** under the 3D view makes one from where the view looks: a picture, a turn or the parts coming together, as a GIF or a video, on white, grey or clear, in each of the four shapes; the chat keeps it to download.
- **The same rules.** `render_product` waits as `render_3d` does: while layers that the agent hid stay hidden, until the parts that the laser cuts are placed and those that move have their joints, and for the window of Promptline; only where the user asked in so many words does `bare` leave the engravings out. It names every reason at once, such as a GIF asked for a still picture or a clear background in a JPEG.

[Decision 0449](decisions/0449-promptline-turns-the-model-in-3d-itself-with-three-js.md) says why.

### Hinges, locks and the assembly

Promptline makes the parts that move and puts the parts together by itself.

- **Kits that move.** *Hinge, Latch or Lock…* of the + and `add_mechanism` make a pin hinge for a lid, a sliding latch or a number lock with its code, each as a kit of parts to cut. The thickness of the material, the play of what moves and the kerf size them.
  - The sheet asks the kind first, then only the numbers of that kind, each with a value that works. The canvas shows the kit as the numbers change, where the pointer was, else in the free room of the plate, clear of what lies there.
  - Numbers that leave a web thinner than the check of the drawing asks for, or a fit with less than 0.1 mm of play for a part, are refused, in the sheet and by the chat alike. The kits keep that web with the widest kerf of the materials, so the check never finds a web of a kit thin. Their press fits and the parts that turn on a pin are no findings either.
  - The inspector of a kit opens its sheet with its numbers again, as `update_mechanism` does.
- **A box with a hinged lid.** *Lid on a hinge* of the box sheet and the inspector, and `hinged` of `add_finger_box` and `update_box`, give a box a lid without fingers, which a pin hinge at its back opens.
- **A living hinge for a bend.** *Living Hinge for a Bend…* of the context menu of a part and `add_living_hinge` cut a living hinge across it, as long as the middle of the material round the bend.
- **Shorter or longer.** *Stretch…* of the context menu of a path and `stretch_path` make it longer or shorter at a cut, such as the stakes of a cake topper, also one that was imported.
- **Scaling a kit.** *Scale Keeping the Slots…* of the context menu and `scale_keeping_slots` scale plates such as a plane, while their slots and tabs keep the thickness of the material.
- **Assembling.** *Assemble in 3D* of the menu, the button of the 3D view while the parts lie flat, and `assemble_parts` put the parts together in one step, which undo takes back: the panels of each box as its generator drew them, each hinge, latch or lock on its box with the joints that move it, and plates by their slots and tabs, where each fits best without running into another. The 3D view opens and the parts come together in it; the agent's call offers the view in the chat, and with `solidcraft` builds the model in SolidCraft too. Tests, samples, spares and jigs stay out, and parts that nothing joins lie beside the others.
- **By slots and tabs.** Plates go together where their open slots cross, their tabs stand in mortises and their fingers in the gaps of an edge, also plates drawn in another app: slots with the ribs of a press fit, corners a little off square or rounded, and points drawn twice. A part goes on where most of its slots and tabs meet those of the parts placed at once, and a single slot only where it tells where the part goes: two plates crossed whose edges end flush on both sides, or a ring of slots alike that copies of a part fill, as the treads round a wheel, which stand tilted in the slots between the axes. Copies of a part go on alike, however nesting turned them on the plates. A part whose slots stay empty, as a lid on a box that it doesn't belong to, comes off again with the parts on it, so that no part lies wrong. A kit of some 150 parts goes together in seconds.

[Decision 0481](decisions/0481-hinges-and-locks-are-kits-and-the-parts-assemble-by-their-joints.md) says why.

### Taking an answer back

Under each answer of the agent that changed the drawing, a row says how many steps it made, such as *Steps of the agent: 3*, with two buttons:

- **Before**, held down, shows the drawing as it was before the answer, and lets go of it after.
- **Undo This Answer's Changes** takes back all the steps of the answer in one step, which the canvas follows at once. The row then says *Changes taken back*, and **Bring Them Back** brings them back as one step. Undo and redo take that step like any other.

The row stays under every answer whose steps the history still holds, also under older ones. Steps that came after an answer, by you or by a later answer, can't stay without it: Promptline asks first, *Undo the later changes too?*, and **Undo All** takes the answer and everything after it back in one step, which **Bring Them Back** brings back as a whole. In a project opened again, the row only says how many steps the answer made, as the history starts anew with the file. The phone shows the same row ([Promptline on the phone](phone.md)).

### Searching the chat and its pictures

A long chat opens fast, also one of thousands of entries with hundreds of pictures: the window draws its newest part first and the older parts as you scroll up, while the message you read stays where it is. The search and **Pictures and PDFs** cover the whole chat all the same, and a place or a picture further back draws its part of the chat and shows there.

Over a chat with messages, a field searches it, as **Ctrl+F** (**Cmd+F** on macOS) does from anywhere in the window, a field included. The words are found as typed, without regard to case, in the messages, the answers, the thoughts shown and the titles of the slideshows, not on their buttons. Each place is marked, the one shown now stronger, from the newest, and the field says which of how many it is: *3 of 7*. **Enter** and the arrow up go to the one before, **Shift+Enter** and the arrow down to the one after, round at the ends, as do the two arrows beside the field. **Escape** empties the field. Where the chat changes, as the agent answers, the search goes on in the chat as it is now. In a long chat, the part not drawn yet is read once, a little at a time, as the field gets the focus, so the window stays free while it reads; the field says *…* until it found a place or read all, and a place found far up draws the chat up to it in one go.

Read further up than a few lines, an arrow down shows over the end of the chat; a click on it goes back to the newest message, and the arrow goes. The chat of the phone has the same arrow.

**Pictures and PDFs** beside the field shows everything that the chat made in a sheet, the newest first: the pictures as tiles, the PDFs and other files as rows with their size and when they were made. The card of a file in the chat and on the phone says when it was made, too, and the phone has the same sheet ([Promptline on the phone](phone.md)).

- **Versions:** the PDFs of one name, as an assembly guide that the chat made again, show as one row, the newest; **2 older versions** under it unfolds the others, each with its date, to open or to download.
- **A picture large:** a click on a picture shows it large, whole as its file is, with the arrows and the arrow keys to the others, **Download**, **Show in Chat**, which closes the sheet and shows the picture in its slideshow, marked for a moment, and **Draw on It**, which opens the pad of a sketch over the picture ([A sketch for the chat](#a-sketch-for-the-chat)). **All** and **Escape** go back to all of them.
- **Files:** a click on a PDF opens it in the program of the system, and each tile and row downloads from its own button.

### One process for the chat

Claude Code runs as `claude -p --input-format stream-json --output-format stream-json` and waits for the next message after each answer. A new process takes over, with `--resume` and the session of the chat, where a message needs what only a start sets: another pace, the tool Read for files that go with it, another command or another session, such as the chat of another tab. Another model needs no new process: Promptline asks for it with a `set_model` request of the protocol of Claude Code, and starts a new process only where that isn't answered within ten seconds. The stop button ends the process with all that it started; the next message starts a new one. A process that ended between two messages hands the message on to a new one. As you click into the field or write, and no turn runs, Promptline starts the process for the next message ahead of it, where none that fits waits: after the app starts, after the stop button, in another tab, with files or without, so that the message needn't wait the seconds of the start of Claude Code and the list of its tools. The model for it is the one that the list under the chat chose, the strongest for **Automatic**; a message for another model asks for it by `set_model` as above.

### Writing while the agent works

The field of the chat stays open while the agent works. A message sent then steers the turn that runs, and the agent reads it at its next step:

- **Claude Code** runs with `--replay-user-messages`. The message goes onto its input at once, and Claude Code reads it after the tool that runs, in the same turn. It says each message again as it reads it, which is how the chat knows when it took the message. A result that comes before it read the message doesn't end the turn: Claude Code answers the message in a turn after, in the same process. A Claude Code that doesn't say again what it reads gets the message only after its turn, as a message of its own.
- **Codex** reads its input only once. Promptline stops it at the next point where no tool of Promptline runs, so that no change is cut in half, and goes on with `codex exec resume` in the same session, with the message and the note that it was stopped. All that it did before stays in the session.

The files and the objects of the field go with the message, a message of files alone too:

- **Claude Code** may run without its Read tool, which it has only where the first message of the turn came with files. So the pictures, the PDFs and the texts of the message come as parts of its line of input, as the model reads them: each picture as a JPEG of at most 1568 pixels, a text of at most 100,000 characters, all of them at most 20 MB in base64. The SVG files, the Illustrator files and the projects of xTool Studio and xTool Creative Space come by their paths, which `read_svg`, `import_svg`, `import_pdf` and `import_xs` read.
- **Codex** gets the pictures with `--image` as it goes on, and the paths of all files, as with a message.

Until the agent reads it, the message waits over the field with its files. Then it shows in the chat at that point, marked as written in between, with its files, and the chat of the project file keeps it there. A message that comes after the last answer of the turn goes to the agent as one more turn of the same message, before the check of the drawing. A message that the agent didn't read before Stop ended the turn comes back into the field, its files with it; one that it read stays in the chat, also where the turn ended as it read it. The chat of the phone shows the waiting messages too, at its end.

The process ends cleanly:

- with the chat of its tab, when the tab closes or another tab, a new document or another project brings its own chat;
- with the last window;
- before the app quits, which waits for it a few seconds at most. On Windows `taskkill /T` ends it with all that it started, which `kill` alone leaves behind.

If the app crashes, the input of the process ends, and Claude Code ends with it. For a process that stays anyway, the app keeps the number of each one it starts in `claude-processes.json` in its data, with the number of the app and the path of the configuration of MCP of the profile. The next start ends each one whose app no longer runs and whose command line still holds that path, with all that it started. A number that another program got since is left alone.

### A sketch for the chat

**Sketch** beside the paperclip opens a pad for a drawing by hand. **Add to Chat** puts the sketch as a picture chip into the field, *Sketch.png*, where you write what it is for and send it as any file. The pad has:

- **Tools:** a pen, a line, a rectangle, an ellipse, a text, a dimension and an eraser, three widths, four colours, **Undo** (also Ctrl+Z or ⌘Z) and **Clear**. The paper stays white in the dark too.
- **A text:** a click puts a field where the text begins. Type a short text, at most 80 characters; Enter puts it on the paper in the colour of the pen, the larger the wider the pen, and Escape drops it.
- **A dimension:** drag a line between two points. It gets an arrowhead at each end and a field for its value, such as *30 mm*, written along it. Over the drawing the field offers the length drawn in mm, which you keep or type over. The eraser takes a text or a dimension away whole, and **Undo** brings it back.
- **What lies behind:** the part of the canvas that the window shows, faint, so that the strokes lie where they belong on the drawing; **Blank** takes plain paper for an idea of its own. The list beside **Blank** offers what the window shows, each plate of several by its number and its name, the photo of the bed, and the newest pictures of the chat. Another choice puts that behind the strokes drawn, which stay where they lie on the paper.
- **A picture of the chat:** **Draw on It** under a picture shown large in **Pictures and PDFs**, a picture that the agent made or a view of the 3D model, opens the pad over that picture, whole; of an animation, over the frame that it showed. Draw on it what should change, such as an arrow and *thicker here*.

The agent gets the sketch as a file that it reads, and a paragraph that says what it is: rough, made by hand, to be understood in the context of the drawing and of the message and drawn cleanly with the tools, straight lines, true circles and round sizes where they are meant, never traced stroke by stroke and never placed as a picture unless the user asks. `show_pictures` shows a sketch to the agent too, by its path. The paragraph says further:

- **Over the drawing:** where the sketch lies: the x and y of its edges on the artboard in mm, and how many mm one of its pixels is, so that the agent places what it shows where it was drawn. A sketch on a plate says which plate, and its edges in mm of the canvas, where the plates lie side by side; one over the photo of the bed says so, with the edges of the photo.
- **On blank paper:** an idea, whose place and size the agent chooses.
- **Texts and dimensions:** each as a line of its own, with its words and its colour. Over the drawing, a text says where it begins in mm, and a dimension the x and y of both ends in mm and the length drawn; elsewhere they lie in pixels of the sketch. A text or a dimension says in words what the user means, and the value of a dimension is the size meant, whatever length it was drawn at.
- **A mark-up of a picture of the chat:** which picture it marks up, by its key in the chat and its file: picture 2 of 3 that `generate_pictures` made, a view of the 3D model by its title, the picture that the user chose or a photo that the user sent; of an animation, which frame showed. The agent takes it as a change of what that picture shows, never traces the marks and never places the sketch.

On the phone the pencil beside the camera opens the same pad over the whole page, for a finger, with the text and the dimension too: the drawing lies faint behind it as it looks lasered, the whole artboard, or the paper is blank; **Add to Chat** adds the sketch to the photos of the next message. Of several plates, the pad shows the plate in the middle of the phone's canvas, and its list chooses any other, the photo of the bed or one of the newest pictures of the chat. **Draw on It** under a picture shown whole on the phone opens the pad over that picture.

### The model Automatic

The list of models has **Automatic**, which chooses a model for each message by a plain rule:

- **Opus**, the strongest, for the first message of a chat, a message with files or links, a message longer than 160 characters, and a message that starts something new. These words count as starting something new, in English and German: draw, create, design, generate, build, new, picture, photo, box, series; zeichne, erstelle, entwirf, gestalte, generiere, baue, neu, Bild, Foto, Box, Schachtel, Serie, with their endings.
- **Haiku**, the fastest, for any other message: a short change in a chat that goes on, such as "Make it 10 mm wider" or "Round its corners with 3 mm".

A click on an answer that the agent offered as a button, such as "Open it in xTool Studio", that is such a small change by this rule goes to Haiku from any model that the list chose, such as Opus, and to Codex at the low effort. With the default of Claude Code it stays as it is: that model has no alias to switch back to, and a new process takes longer than Haiku saves.

The process of the chat switches between them by `set_model` without a restart. The rule lives in `src/main/agents/auto-model.ts`. Measured on six follow-ups in one process (three small changes, twice), the median answer took 4.0 s with Haiku, 4.6 s with Opus and 5.6 s with Sonnet, which is why Sonnet is not the fast one.

The instructions of the server ask the agent to work in few rounds: the calls that don't depend on each other in one message, the document read once, and one preview at the end. Each round of the model is a wait for the user.

Where the agent says nothing for 60 seconds, other than while a tool of Promptline runs, the chat shows how long it waits, with **Try again** and **Stop**. Try again ends the process and sends the message once more; where the agent had changed the drawing already, the message asks it to read the drawing again and go on with what is left. `PROMPTLINE_STALL_MS` takes another while, in ms, for the tests.

If `claude` is missing or not signed in, the chat says so and how to fix it. Codex needs the Codex app of OpenAI, signed in with ChatGPT; the list of models says so where it isn't there.

## Pictures from a prompt

The list under the chat chooses who makes new pictures:

- **ChatGPT** through Codex, with the plan of the user;
- **OpenAI API** with a key of your own, by `gpt-image-2.6-sunburst`, which OpenAI names in place of `gpt-image-1` that it shut down on 23 October 2026;
- **Nano Banana 3** or **Nano Banana Pro** of Google, by the Gemini API with a key of your own from [Google AI Studio](https://aistudio.google.com/apikey): `gemini-nano-banana-3` for about $0.034 a picture, `gemini-3-pro-image` for about $0.134;
- **Nano Banana 3**, **Nano Banana Pro** or **GPT Image 2.6** through [OpenRouter](https://openrouter.ai), with one account of yours and its credit, signed in with a click in place of a key;
- **No pictures**.

You save a key in the settings under **Pictures**, where **Get a key** opens the page of the provider that makes one. Promptline asks the provider once whether it takes the key, by a request that costs nothing, and saves no key that it refuses; where the provider can't be reached, it saves the key all the same. The key goes into the keychain of the system through Electron's safeStorage: the Keychain on macOS, DPAPI on Windows, the secret service on Linux. The file `provider-keys.json` in the data of the app holds only what the keychain sealed, and the page never gets the key back. Where the system has no keychain, the settings keep no key.

**OpenRouter takes a sign-in in place of a key** ([decision 0663](decisions/0663-pictures-of-openrouter-come-by-a-sign-in-in-the-browser.md)). **Sign in with OpenRouter** under **Pictures** opens the page of OpenRouter in the browser of the system; once you allow it there, OpenRouter sends the browser back to Promptline with a code, which Promptline trades for a key of its own, named *Promptline* among the keys of your account, and keeps it in the keychain as it keeps any key. The browser shows that it is done, and the tab may close. A key that you made on the page of OpenRouter goes into the field beside it as well. Signed in, the settings show what is left of the credit of your account, or what the key spent where OpenRouter doesn't tell the credit to it, and **Add credit** opens the page of OpenRouter where you buy more. After each job of OpenRouter, the chat says what credit is left. Where the credit is used up, or the limit of the key is reached, the chat line of the job says so and where to add credit; where a model at OpenRouter fails, OpenRouter charges nothing for it. **Remove** in the settings removes the key from Promptline; the key itself stays in your account of OpenRouter until you delete it there.

Nano Banana makes each picture in a request of its own, at 1K in the proportions asked: 1:1, 3:2 or 2:3, through OpenRouter as well. Nano Banana 3 makes a clear background itself where the request asks for one; for Nano Banana Pro, Promptline clears it after, as it does for ChatGPT. A region of a picture to remake goes as the picture and the picture with the region marked, as the Gemini API takes no mask. Where Google refuses a picture by its rules, or its limits or the credit of the key's project are reached, the chat line of the job says so.

**What pictures cost.** The pictures of a key of your own cost your own money, in US dollars as the providers charge, so the chat says what they cost ([decision 0659](decisions/0659-pictures-of-a-key-show-what-they-cost-and-a-budget-limits-them.md)):

- the list of picture models names the price of a picture where the provider gives one, and the row of a job that runs what the job will cost;
- once a job is done, the chat says what it cost, from the tokens that the provider counted or, for OpenRouter, from what its answer says it cost, and what this month cost so far; `generate_pictures` gives the agent the estimate too;
- each picture keeps what its request cost, which the inspector names with its prompt;
- a **budget of pictures a month** under **Pictures** in the settings stops a new job once this month cost as much, with the estimate of the job where the provider prices a picture. The settings show what this month cost so far; the file `picture-spend.json` in the data of the app keeps the last twelve months.

The prices are those of the pages of the providers on 20 December 2026; a provider may charge otherwise later. OpenAI gives no price of a picture before, so a job of the OpenAI API shows its cost only once it is done. ChatGPT through Codex costs nothing beyond the plan of the user.

`generate_pictures` makes the pictures in the background: it answers at once with a job, so that the turn ends and the chat goes on while the pictures take their minute or two. The chat shows a row with a turning ring and the time that the job runs, then the pictures as a slideshow, or why there are none. The agent waits for a job with `wait_for_pictures` where it needs the pictures in the same turn, at most five minutes. Given `place`, a light grey placeholder holds the place on the drawing until the first picture takes it, as wide as the placeholder and in its own proportions; where the job makes none, the placeholder goes again. A placeholder that the user deleted or replaced meanwhile is left as it is. [Decision 0240](decisions/0240-pictures-are-made-in-the-background.md) says why.

The slideshow asks the user to choose: *4 drafts – choose one* over the large picture, numbered thumbnails, the arrow keys and the digits to go through them, and **Use This One**. A click on it sends the choice at once, as a message of the user such as *Take draft 2.* with the picture as its chip, and the agent hears which picture it was, its number and its file, and goes on with it: it places it, or puts it in place of the placeholder or of the picture that the first one took, then vectorizes or engraves it as planned, without asking again. The slideshow folds to the picture chosen, and **Show All** brings the others back. *Place on the Canvas*, *Keep in the Chat* and **Download** stay beside it, quieter, for the picture alone; a picture chosen downloads from the button on its corner. The phone shows the same choice: a tap on a picture shows it whole, with **Use This One** under it.

**The user chooses, not the agent.** Every tool that puts a picture of the chat somewhere refuses a picture that a slideshow shows and the user hasn't chosen with **Use This One**: `add_picture`, `replace_picture` and `put_picture_on_part` on the drawing, `make_assembly_guide` and `edit_assembly_guide` in a guide, and `set_style_reference` as the style of the project. The agent ends its turn and waits for the choice; a guide names every such picture at once. Where the user named a picture in the chat instead, such as "take the second one", or told the agent to choose, the agent gives those words as `said`, which the tools check against the chat; words that the user didn't write are refused too. A picture that the user sent, and the ones that the tools make themselves, such as `sticker_from_picture` and the preparation of `vectorize_picture`, aren't held back.

**A picture for a part.** `generate_pictures` takes in `from` one part of `list_parts`, or a closed shape or group, by its id or name, for a picture made for it, such as a realistic texture of metal or wood on the side of a plane. Promptline draws the part and what lies on it as the picture to start from, framed with a margin of 4 % of its longer side, at least 2 mm, in the shape of picture that wastes the least: square, 3:2 or 2:3. It tells the picture model to keep that framing and to fill the picture edge to edge, and keeps the frame with each new picture. `put_picture_on_part` then lays the chosen one exactly where the part was in it and cuts it to the part's outline; **Use This One** with *Place on the Canvas* does the same. The tools refuse the ways round it: `add_picture` refuses a picture drawn for a part, `replace_picture` a picture cut to a part, and `generate_pictures` a second part or a `place` with a part. [Decision 0457](decisions/0457-drafts-come-side-by-side-one-spot-changes-alone-and-a-project-keeps-one-style.md) says why the cut is baked into the picture's alpha.

**The pictures of the tools are files of the chat.** A picture that a tool shows the agent, such as one of `render_preview`, is kept as a file of the chat as well, and the answer names its path: the agent gives it on to `generate_pictures` in `from`, as the picture to start from, and to `show_pictures`, `add_picture` and `put_picture_on_part`, as `show_3d` gives its stills. Before, only pictures that the user sent could start a new one, and the agent found no way to show the picture model a render of its own.

**What the chat makes stays.** The app keeps what the chat makes in its data, in `chat-files` beside the settings, not in a temporary folder that the system empties:

- `guides`: the assembly guides, each with what it is made of and its pictures;
- `tool-pictures`: the pictures that the tools show the agent, such as those of `render_preview`;
- `exports`: the files of `export_file`, which the chat offers to download;
- `views`: the views of the 3D model of `show_3d`, with the still that a guide takes;
- `pictures`: the new pictures of the picture model, with the pictures that a request starts from.

A chat opened again after a restart still offers its guides and exports to download, edit and show on the phone, the user still chooses of its slideshows and places their pictures, and the agent still finds the pictures and views by the paths that it was given. Those of an older Promptline lay in temporary folders: opening the chat copies each guide there, and a path of such a folder reads the copy, as the chat and the agent still name it so.

The page of a guide is printed to its PDF from a file in the folder of the guides, which goes once the PDF is made. Only the outlines and pictures that SolidCraft takes into its design lie in the temporary folder of the system, in the one folder `promptline-solidcraft`, which each build writes over, as SolidCraft keeps a copy of each in its file. `open_in_xtool` and **Open in xTool Studio** never used one: the project of xTool Studio goes beside the project, with its pictures inside it. Promptline removes nothing from the temporary folder: a folder of an older Promptline stays there for the chats that name its files, the pictures of the tools above all, which the chat and the transcript of its agent name by their paths.

The agent sees new pictures without opening their files, which lie in the folder of Codex, outside its own: `wait_for_pictures` answers with the pictures themselves, at most 384 pixels on their longer side, after their paths, and `show_pictures` shows any picture of the chat by its path, such as the one chosen. The instructions of the server give the pictures a paragraph of their own: of several, the agent never chooses one itself unless the user tells it to, says that they come in the chat, and ends its turn; a choice comes as the next message, which it goes on with.

**Drafts side by side.** Several drafts are as many runs of Codex at once, at most four, each making one picture, or as many requests to the API. Each draft goes into the slideshow as it comes, so the first shows after the time of one picture rather than of all, and the row of the job says how many are there, such as *2 of 4*. A run that fails leaves the others; the job fails only where none made a picture.

**Cancel.** The row of a job that runs has **Cancel**, in the window and on the phone, and the agent has `cancel_pictures`. The runs of Codex end and the requests to the API stop at once. The pictures that came stay in the slideshow, and the placeholder of a job that brought none goes. The chat says *Pictures cancelled.*, and `wait_for_pictures` answers `cancelled`.

**A format that fits.** A picture comes in the shape of what it is for: landscape at 1536 × 1024 pixels, portrait at 1024 × 1536 or square at 1024 × 1024. Promptline takes it from the place (`place`), from the part that a picture is for, or from the picture that it starts from, else square; the agent names one with `format`. Codex hears it in the prompt, the API gets it as its `size`.

**Without a background.** `transparent`, or *Without background* under the chat, asks for a picture on a clear background: the API with `background: transparent`, Codex in its prompt. Where a picture comes on a plain background all the same, Promptline clears it from the edges inwards; a busy background stays as it came.

**Styles for the laser.** The list *Picture style for the laser* under the chat, and under the field of the phone, chooses one of six styles: line drawing, woodcut, stipple, high-contrast grey, relief and photo for engraving. Each tells the picture model what the laser needs, with the material of the artboard and the module that engraves, such as fine lines for the blue diode and bolder ones for the CO2 laser. The agent passes `style`; the one that the user chose under the chat is the default of its requests.

**Change only this.** Under a picture of a slideshow, **Change only this** shows it large: a brush, a lasso and an eraser mark the spot, and a line says what changes there. Only that spot is made anew. The rest stays exactly as it was, pixel for pixel, as Promptline lays the new spot into the old picture with a soft edge of a few pixels. The API gets the spot as its mask; Codex gets the picture and the spot marked in it, and Promptline cuts its answer to the spot. The phone has the same sheet, marked with a finger. The agent does it with `change_picture_region`, the spot as a box or a mask.

**One style for the project.** The first picture that the user chooses of a slideshow becomes the style reference of the project: small, in the project file, shown under the chat. Later pictures take it along as a reference of their style, so that all sides of a box look alike. Under the chat, the user turns it off for new pictures or removes it, and **As style of the project** under another picture takes that one instead. The agent does the same with `set_style_reference`, and leaves it out of one request with `style_reference: false`.

**Sharp for its size.** A picture with clearly fewer pixels than its size needs, less than 80 % of the lines per mm of its engraving, 254 dpi on the X1, or of 300 dpi for a print of the O1, is coarse: it would be engraved or printed blurred. The inspector says so under the picture, with its dpi, and offers **Bring to 500 PPI**; the check lists it as a warning, `coarse` with its dpi, and the agent offers `bring_picture_to_500_ppi` or `upscale_picture`. Real-ESRGAN (realesr-general-x4v3, BSD-3-Clause) makes it larger here on the computer, tile by tile, in a worker of the window, as the bar above the canvas shows; it downloads once, 2.5 MB. Where it can't download, Lanczos with a little sharpening makes the picture larger, which makes up no detail, and the bar says so. The picture keeps its size in mm, and an engraved picture is engraved again. [Decision 0457](decisions/0457-drafts-come-side-by-side-one-spot-changes-alone-and-a-project-keeps-one-style.md) says why the drafts run side by side, how one spot changes alone, and why a project keeps one style.

**500 PPI for generated pictures.** A picture that the picture model made, placed by Use This One, `add_picture`, `put_picture_on_part`, a placeholder or the drafts, keeps exactly 500 pixels per inch of the size that it lies at, so that the same engraving settings give the same result at every size: 300 × 300 mm are 5906 × 5906 pixels. The picture as it came stays with it in the project (`unscaled`); after every step that places it or gives it another size, Promptline makes it again from that one, never from an earlier resample, in the background while the chat goes on, as the bar above the canvas shows. First Lanczos makes it 500 PPI in a moment, in a worker of the window, and where it grew, Real-ESRGAN then makes it sharp, which takes minutes; each change becomes part of the step that caused it, so that undo takes them back as one. An export, `open_in_xtool`, `export_svg`, `export_file` and `compare_engraving` wait for the first, never for the model. A picture whose print passes on the O1 print no colour, only white, varnish or a relief, is made 500 PPI by Lanczos alone: its masks need no detail made up. The inspector shows the pixels per inch under a picture; a photo that the user placed keeps its own pixels, with **Bring to 500 PPI** beside them, which `bring_picture_to_500_ppi` does for the agent. Opaque pictures are kept as JPEG, those with clear parts as PNG. [Decision 0473](decisions/0473-generated-pictures-keep-500-ppi-made-again-from-the-picture-as-it-came.md) says why.

**Large pictures on the canvas.** A picture of more than 16 million pixels is decoded by that worker too, whole and as a copy of at most 2048 pixels a side, which the canvas draws where it shows the picture no larger. Its box shows faintly for the moment that it takes, or the picture as it was before, and the window goes on answering. The window keeps up to 768 MB of decoded pictures, the one drawn longest ago going first, so that `render_preview` and the canvas decode each picture of a drawing of a few dozen once.

**Motifs of others,** such as a character of a game or a film, a logo or a brand, are the user's decision: what is fine for private use, the user knows. The agent says so once, in one sentence, then draws, traces or generates the motif as asked.

The picture model may still refuse it by its own rules, as those of OpenAI and Google often do for such characters, with a *safety rejection*. Promptline can't switch that off, and the agent doesn't disguise the motif to get past it. The chat line of the job then says so and names what works without a picture model: a picture of the motif that the user sends, which **Vectorize for the Laser** traces into lines.

Each picture placed from the chat keeps its prompt, its provider and its model in the document. The inspector shows them when the picture is selected, and the project file keeps them.
