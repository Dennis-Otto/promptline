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
| `scale_keeping_slots` | Scales a kit of plates while its slots and tabs keep the thickness of the material, or brings a kit drawn for another thickness to it ([hinges, latches and locks](3d.md#hinges-latches-and-locks)) |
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
| `list_plates` | Lists the plates with their names, places, machines, objects and times, the sheet of a plate whose parts are of [another thickness](3d.md#parts-of-several-thicknesses), and the plate that the window shows |
| `show_plate` | Shows a plate in the window and on the phone, as a click on it does |
| `add_plate` | Adds an empty plate after the last one |
| `remove_plate` | Removes an empty plate; those after it move up |
| `name_plate` | Gives a plate a name besides its number, such as *Oak* |
| `set_plate_machine` | Makes a plate on a machine of its own, the X1, the C1 or the O1 |
| `set_plate_back` | Engraves a plate on both sides, as two jobs with a turn between them |

### xTool Studio and several devices

| Tool | What it does |
| --- | --- |
| `open_in_xtool` | Opens a plate, some objects of it or one print in xTool Studio, never vinyl for a laser, and layers without power and speed only as the user says so, from a file beside the project ([the files](xtool-devices.md#several-plates)) |
| `set_laser_modules` | Sets which module of the X1 cuts, scores and engraves, and gives the layers its values |
| `list_print_passes` | Lists the prints of a picture that lie on top of each other on the O1 ([prints on top of each other](xtool-devices.md#prints-on-top-of-each-other)) |
| `add_print_pass` | Adds a print of colour, white, varnish or relief to a picture on the O1, or the prints of a preset |
| `update_print_pass` | Changes a print: its ink, name, place, finish or height, or removes it |
| `set_pass_mask` | Says where a print prints, by colours picked on the picture, holes, specks and brush strokes |
| `align_print_to_scan` | Lays a picture onto what the O1 printed of it before, by the scan of the board |
| `preview_print_passes` | Shows the prints on the material of the scan, with or without the white |
| `list_steps` | Lists the steps of [a project on several devices](xtool-devices.md#a-project-on-several-devices), each with its device and state |
| `set_step` | Sets the state of a step, the device that cuts a print, or the mat of the C1, all in one step or nothing |
| `open_step_in_xtool` | Opens one step in xTool Studio, once the steps before it on its material are done |
| `measure_device_offset` | Measures how far a print of the O1 lies off in the X1 or the C1, and keeps it |

### Files, guides and quotes for the user

| Tool | What it does |
| --- | --- |
| `save_xtool_files` | Writes a file for xTool Studio for each plate that holds something, in a folder that the user chooses |
| `make_assembly_guide` | Makes an assembly guide of the design as a PDF, with pictures of each step, and checks its steps first ([assembly guides](#assembly-guides)) |
| `edit_assembly_guide` | Changes a guide of the chat, such as its texts, its cover or one step, or brings it to the design of now, as a new version |
| `quote_price` | Reckons [the quote](xtool-devices.md#a-quote-for-a-job) for one piece and for a count, with what it still needs to know; as a PDF where asked |

### The model in 3D

| Tool | What it does |
| --- | --- |
| `list_parts` | Lists the parts that the laser cuts out, each with its plate, box, area, holes and place in 3D |
| `place_parts` | Places parts as they go together: corner, facing, turn, tilt, what each is glued on, and `sheets` for [parts of another thickness](3d.md#parts-of-several-thicknesses); says what doesn't fit and which engravings are hidden |
| `assemble_parts` | Puts boxes, kits and slotted plates together in 3D by their joints, in one step, also of several `sheets` ([put the parts together](3d.md#put-the-parts-together)) |
| `make_board_kit` | Makes a piece of boards from where they lie in space, such as a birdhouse or a shelf, with fingers, tabs and slots, on plates and together in 3D ([in your words](3d.md#a-piece-of-boards-in-your-words)) |
| `make_flat_parts` | Takes a 3D model, such as an STL or a 3MF, apart into boards and layers for the laser, on plates and together in 3D ([a 3D model in flat parts](3d.md#a-3d-model-in-flat-parts)) |
| `set_joints` | Sets the hinges and slides of the model, each with its axis and how far it moves |
| `label_parts` | Scores the letter of the guide onto each part, where the piece hides it ([part letters](#part-letters)) |
| `offer_3d_view` | Offers the model in the chat, to turn in Promptline and on the phone ([the model in Promptline](3d.md#turn-the-model-in-promptline)) |
| `render_3d` | Draws technical pictures of the model with shadows, such as a step or the parts apart ([pictures for guides](#pictures-for-guides)) |
| `render_product` | Draws [product pictures](3d.md#product-pictures) of a box as of a mug, a crystal or a night light, as a picture, a GIF or a video |
| `make_approval_sheet` | Makes [the page that a customer approves](3d.md#a-page-for-the-customer-to-approve), with pictures, names, size and a line to sign, as a PDF or a picture |
| `build_in_solidcraft` | Builds the design in SolidCraft and checks it against the plates ([SolidCraft](3d.md#build-the-design-in-solidcraft)) |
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
| `import_svg` | Places drawings of SVG and DXF files sent with the chat, at their size, a size given, or as large as they fit; with `as_in_file` on layers that cut, score and engrave as the file says |
| `read_svg` | Reads what an SVG file holds, its markup included, to build on it |
| `import_pdf` | Places a PDF or an Illustrator file as vectors true to size, each page on a plate |
| `import_xs` | Places a project of xTool Studio or xTool Creative Space with its layers, values and canvases |
| `read_web_page` | Reads a page of the web that the user linked or a search found: its text, links and pictures, and keeps its drawings, PDFs and models as files of the chat ([research on the web](check-and-chat.md#research-on-the-web)) |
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
| `split_part` | Splits a part larger than the machine into numbered pieces that join, or plans them, with where each seam runs and may run ([a part larger than the machine](xtool-devices.md#a-part-larger-than-the-machine)) |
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
| `mark_name` | Marks the name within the outline of a design, such as that of a family in a round sign: what it says and its box in mm; or takes the mark away |
| `change_name` | Draws another name in such a design with the picture model, in the look of the old one, and puts the best draft into its outline by itself; or puts in the draft that the user chose |
| `draw_names` | Draws each name of a list, a table or a CSV into the same design or template, one after the other in the background; says first how many are new, their pictures, their time and their cost where asked; goes on where a list stopped, and draws some names again |
| `review_names` | Shows the names as they are drawn, side by side, to read them letter by letter; takes another draft of a name, leaves it out or takes it in again |
| `lay_out_names` | Makes a piece of each name of the list, as often as it says, and nests them onto as many plates as they take, as one step |
| `make_exact` | Makes the round and straight edges of paths exact, as those traced from a picture: true circles, a ring of one width, straight bars; free curves, such as letters, stay as they are |
| `round_corners` | Rounds the sharp corners of paths by a radius, between straight sides and curves: all of them, only the inner or the outer ones, or those near a point |
| `add_contour` | Draws a contour at a distance round shapes or what a picture shows, outside or inside |

### Constraints and followers

| Tool | What it does |
| --- | --- |
| `set_parameter` | Sets a named parameter, a number or a formula, or renames it in every formula; every field that names it follows |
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
| `make_sticker` | Makes stickers of objects, a group as one: printed, with a cut contour at a distance and a bleed |
| `sticker_from_picture` | Makes a sticker of a photo in one step, its subject cut out |
| `add_sticker_sheet` | Fills a sheet with copies of a sticker, cut out one by one or kiss cut |
| `add_peel_tabs` | Gives stickers a tab or a border to peel them by |
| `add_registration_marks` | Adds dots in the corners of the artboard that the camera finds to lay a cut onto a print |
| `add_weeding` | Adds a frame and lines, so that the vinyl round a design peels off in pieces |
| `make_vinyl` | Cuts a design in vinyl of several colours, a plate for each; never on a plate of the X1, as vinyl is PVC |
| `add_iron_on_template` | Makes a template that holds the pieces of a design in place on a garment |

### Pictures

| Tool | What it does |
| --- | --- |
| `add_picture` | Places a picture of the chat on the drawing, without the clear rim round what it shows; `keep_rim` leaves it |
| `replace_picture` | Puts a picture of the chat in place of one of the drawing |
| `put_picture_on_part` | Lays a picture onto a part and cuts it to the part's outline |
| `crop_picture` | Cuts a picture to a part of it, or has it cover a whole area, such as the material, and cuts off the rest at the end that you say |
| `remove_background` | Clears the background of a picture here on the computer, a plain one by its colour, any other by ISNet, and cuts its clear rim off |
| `cut_out_object` | Cuts out the one object at a point of a picture, by SAM here on the computer |
| `draw_as_lines` | Draws a picture again as clean black lines, here on the computer |
| `read_text` | Reads the text of a picture by Tesseract here on the computer, and writes it in its place where asked |
| `vectorize_picture` | Makes a picture a drawing for the laser: outlines to engrave or to cut, its round and straight edges exact, or middle lines |
| `trace_picture` | Traces a picture into its dark shapes, or into up to 16 colours |
| `engrave_picture` | Prepares a picture for raster engraving, in grey or in dots ([raster engraving](pictures.md#raster-engraving)) |
| `compare_engraving` | Shows a picture in every raster method side by side, for the user to choose |
| `make_depth_map` | Makes a depth map of a picture for relief engraving |
| `make_layered_picture` | Makes a picture into 2 to 6 sheets to cut and stack |
| `upscale_picture` | Makes a picture 2 to 4 times larger and sharp, here on the computer |
| `bring_picture_to_500_ppi` | Keeps a picture at 500 pixels per inch of its size from now on |
| `generate_pictures` | Has the picture model make up to four new pictures in the background ([pictures from a prompt](pictures.md#pictures-from-a-prompt)) |
| `make_wrap_picture` | Makes a picture that goes all the way round a cup, its ends joined, or joins those of a picture that is there, and lays it round the cup ([all the way round a cup](pictures.md#all-the-way-round-a-cup)) |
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
| `align_camera` | Finds these crosses on a photo, aligns the camera by those that agree and says how exactly |
| `set_bed_photo` | Shows, hides, moves or removes the photo of the bed and what was found on it |
| `set_material_zone` | Says where the material lies, which nesting fills and the next photo keeps, takes away what is no holder, or finds it all again |
| `read_device_tests` | Reads what the user found in [the guided test of their devices](xtool-devices.md#a-checklist-for-the-first-tests), and one test whole with its photo |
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
| `list_orders`, `get_order` | List the orders with what is late or due soon first, by `filter` and `search`, and read one with what went to xTool Studio for it and with which values, as [Orders](orders.md) describes; the contact data of the customer comes only with `contact` |
| `add_order`, `update_order`, `delete_order` | Add an order for the project that shows, change its customer, its day, its price, its state or its project, and delete one, once the user agreed in a window |
| `mark_run`, `make_again` | Note that a file really ran, the newest opened unless `run` names another, and open exactly the file that ran once more, where it is still the same |
| `list_results`, `delete_result` | List how jobs on a material came out, with the values that are proven for each process, and delete one, once the user agreed in a window, as [Results](results.md) describes |
| `add_result`, `keep_values` | Keep how a job came out, by the `verdict` of the user, `weak`, `good` or `strong`, and answer what to try next; and take those values for the material, and with `drawing` for the drawing, once the user agreed |
| `list_materials`, `set_material` | List the library of materials with their presets, their proven values and their prices, and set the material of the drawing |
| `add_material`, `update_material`, `remove_material`, `restore_materials` | Add a material, change it, delete it, and bring Promptline's own back as they came, all or with `ids` one that was deleted |
| `add_material_sample` | Adds an example photo of a material, by which the photo of the bed is recognized |
| `save_preset`, `apply_preset`, `rename_preset` | Keep the values of a layer, with the lines, dots and beam of an engraving, or of a test cell as a preset, set layers to one, and rename or delete it |
| `make_material_test` | Lays out a grid of powers and speeds, each cell with values of its own |
| `make_kerf_test` | Lays out a comb whose slots tell the kerf of a material on a laser module |
| `apply_kerf` | Brings every box, kit and layer of the design to the kerf that was measured |

### The user's blanks

| Tool | What it does |
| --- | --- |
| `list_blanks` | Lists the user's [blanks](editor.md#your-blanks) with their sizes, where they take print, their machines and their prices, and the one that the drawing is for |
| `use_blank` | Lays the drawing onto a blank, by its name, or leaves the one that it lies on |
| `save_blank` | Keeps a new blank, such as a row of a catalog, or changes one, and says what it doesn't know yet |
| `delete_blank` | Deletes a blank for good, once the user agreed in a window |

### The user's stock

| Tool | What it does |
| --- | --- |
| `list_stock` | Lists the user's [stock](editor.md#your-stock): the sheets, the blanks by their number and the offcuts, what is to be bought again, and what the drawing is cut from |
| `save_stock` | Keeps a sheet, a count of a blank or an offcut, or changes one; an offcut takes its outline from the photo of the bed, from what the drawing leaves or from objects |
| `delete_stock` | Deletes a record for good, once the user agreed in a window |
| `find_offcut` | Tries which offcuts take all parts of the drawing, the smallest first, and names the sheets where none does |
| `use_stock` | Lays the drawing onto a sheet or an offcut and nests its parts there, or leaves it |
| `book_out` | Says what a job took and left, and books it in a second call, once the user agreed |

### Layers, the artboard and machines

| Tool | What it does |
| --- | --- |
| `add_layer`, `update_layer`, `move_layer` | Add, change and move a layer: its process, with the values that the drawing's material has for it, its own values, its module of the X1 or its tool of the C1 |
| `remove_layer` | Removes a layer, its objects with it or moved onto another |
| `set_artboard` | Sets the size of the artboard, or the machine that it is the working area of |
| `set_cup` | Makes the artboard the surface of a cup on the rotary attachment of the O1 or of the X1 ([round a cup on the X1](xtool-devices.md#round-a-cup-on-the-x1)) |
| `list_machines` | Lists the machines of xTool and the user's own |
| `save_machine` | Keeps the artboard as a machine of the user's own, changes one or deletes it |

### Inside a crystal

| Tool | What it does |
| --- | --- |
| `set_crystal` | Makes the artboard the front of a block of crystal ([inside a crystal](xtool-devices.md#inside-a-crystal)) |
| `place_in_crystal` | Says how objects become points in the glass, how deep they lie and how large they are |
| `add_3d_model` | Puts a 3D model into the crystal: from a file, built of shapes, or made of a picture; one without a back shows its surface alone |
| `turn_3d_model` | Turns a model of the crystal |
| `render_crystal` | Draws pictures of the crystal as it will look engraved |
| `show_crystal` | Opens the view of the crystal in 3D |
| `export_crystal` | Makes the file for xTool Studio's *Inner engraving* |

### The project, the view and the history

| Tool | What it does |
| --- | --- |
| `save_project` | Saves the project, or lets the user choose where |
| `list_templates` | Lists the user's templates with their fields, the names within their outlines too |
| `insert_template` | Puts a template in, its fields filled; another name within its outline is drawn as `change_name` does |
| `save_template` | Keeps objects or the drawing as a template |
| `rename_template` | Gives a template another name, or deletes it |
| `read_history` | Lists the steps of the drawing with what each did and who made it, and those taken back ([back and forth](#back-and-forth-in-the-history)) |
| `undo`, `redo` | Takes back the newest step of the history, several of them or all after a step, or brings them back |
| `checkpoint` | Keeps the drawing under a name before a risky change |
| `restore_checkpoint` | Brings the drawing of a checkpoint back as one step |
| `list_checkpoints` | Lists the checkpoints of the drawing |
| `get_view` | Reads what the window shows: selection, plate, zoom and switches ([the window and the agent](#the-window-and-the-agent)) |
| `set_view` | Changes the zoom, the grid, the snapping, the outlines or the material preview, for the user to watch |
| `select_objects` | Selects objects in the window, so that the user sees which are meant |
| `note_progress` | Notes what of a task is done and what is left, for the chat and for [the agent that goes on](check-and-chat.md#when-a-limit-stops-the-agent) |
| `run_tools` | Runs many calls as one step ([several tools in one call](#several-tools-in-one-call)) |

### How the tools work together

The tools name an object by its id or by its name: names are aliases, which no two objects or groups share. A tool that takes a list of ids also takes a group by its id or its name, such as the `group-1` that `import_svg` returns, which stands for all its objects, and a layer by its id or its name for all of its objects. A tool that takes one object takes a group of one object too. Where a name is unknown, the error lists the groups, layers and objects of the document, at most 30, so that the next call finds the right one.

`combine_shapes`, `add_contour`, `add_icon`, `make_stamp`, `engrave_picture`, `compare_engraving`, `trace_picture`, `make_layered_picture` and `make_inlay` need the window, whose CanvasKit computes the geometry; it has a minute for one step, as many detailed shapes take it some seconds. While the workers of the window still combine shapes, it says so after each pair and every few seconds, and `combine_shapes` waits on, up to ten minutes, as the outline of a plane can take minutes. Where nothing would change, the error says why: shapes that don't overlap, an open line without an area, a picture or a text without an outline, or a contour inside that leaves nothing of shapes thinner than twice its distance, with their size.

A call that the document refuses answers with an error that says what is wrong and what it takes, so that the agent can correct it.

- **No argument goes unread.** A call with an argument that its tool doesn't have, also inside another, is refused before anything happens, with the arguments that there are: `add_text` with `size` wrote its text 10 mm high before and said nothing. Each refusal names its argument, such as `parts[1].at[2]: expected number`.
- **A name stands for one thing.** Where two layers or two groups have the name that a call gives, it is refused with their ids. A plate goes by its number or its name in every tool that takes one.
- **What a call leaves out follows the window.** Panels, kits, foldings, toppers and parts without a place go onto the plate that the window shows, and a photo of the bed without a thickness lies at that of the drawing's material.

A tool that adds or moves objects answers with their box, x, y, width and height in mm, so that the agent places the next object without measuring first: `add_shape`, `add_text`, `add_icon`, `combine_shapes`, `add_contour`, `outline_stroke`, `group_objects`, `align_objects`, `repeat_objects`, `update_object` and `transform_objects`.

### Back and forth in the history

`read_history` lists the steps as the history panel shows them, the newest first, each with its number, what it did and who made it: you, or an agent by its name. So the chat answers *what did you change since the box?*, and *take back everything after the box* is one call of `undo` with `to`, the number of the step that stays, rather than a call for each step. `undo` with `steps` or `to` never takes a step of yours with those of the agent by the way: it is refused and names yours, unless you asked for them to go too (`users`). `undo` without either takes back the newest step, whoever made it, and says whose it was. `redo` brings back what went, one step or up to a number, until a new step is made.

### Several tools in one call

Each round of the model makes the user wait, many seconds each, far longer than the tools themselves. `run_tools` takes a list of calls, each a tool by its name with its arguments as it takes them alone, and a label, such as "Fill in the names", and runs them in order in one call:

- **One step.** All its changes are one step of the history under its label, which one undo takes back. A step that the user makes meanwhile stays a step of its own between them.
- **Live.** The window draws each change as it happens, with a short pause after it, so that the user sees the changes come one by one. Where the drawing is so large that the window takes longer to draw a change than the next takes to come, it draws the newest with the next frame, once for all that came meanwhile, so that it keeps up with the agent instead of falling ever further behind: ten changes at M showed 8.4 s after they were asked, as the window drew each one in turn.
- **All or nothing.** Where a call fails, the calls after it don't run, and the changes before it are taken back, so that the drawing is as it was. The error names the call and why it failed, with the answers of the calls before it. A call that names no tool, has wrong arguments or can't run inside `run_tools` stops it before any call runs. **Stop** in the chat ends it the same way at the next call.
- **Answers.** It returns the answer of each call in order. An answer over 3,000 characters is cut short: its lists to their first 10 items, its long texts, and else its JSON; where all of them together come to more than 40,000, each is cut shorter still, to 200 characters at least. The tool called alone answers in full. The pictures of `render_preview` and the like follow the answer.
- **What it takes.** The tools that read, `render_preview`, the geometry of the window (`combine_shapes`, `add_contour` and the like) and the nestings (`nest_objects`, `import_svg` with fill, `count_fits` with place, `find_offcut` and `use_stock`) run inside it, each in turn; a nesting shows its tries as it searches, and Escape ends it and with it the whole call.
- **What it doesn't take.** `run_tools` itself; `undo`, `redo`, `checkpoint` and `restore_checkpoint`, as `run_tools` is one step itself; what waits for the picture model, the user or a machine, or for a model of this computer that may download first: `generate_pictures`, `make_wrap_picture`, `wait_for_pictures`, `cancel_pictures`, `change_picture_region`, `change_name`, `draw_names`, `upscale_picture`, `personalize_picture`, `sticker_from_picture`, `draw_as_lines`, `cut_out_object`, `read_text`, `vectorize_picture` with `prepare` or `saveSvg`, `remove_background` unless `method` is `plain`, `make_depth_map` with `method` `picture-model`, `add_3d_model` and `unfold_model` with a picture, `import_atomm`, `open_in_xtool`, `open_step_in_xtool`, `save_xtool_files`, `capture_bed`, `capture_detail_photo`, `measure_height`, `align_camera`, `live_view`, `fetch_c1_scan`, `fetch_o1_scan` with `start`, `cut_scan` unless `from` is `photo` or `fetch` is false, `align_to_marks`, `build_in_solidcraft`, `show_3d`, `read_from_solidcraft` and `wait_for_solidcraft`, `assemble_parts` and `unfold_model` with `solidcraft`, and `save_project`. And what a call that fails couldn't take back: what it offers the user in the chat (`export_file`, `export_crystal`, `make_assembly_guide`, `edit_assembly_guide`, `render_product`, `offer_3d_view`, `export_svg` with `save`, `quote_price` with `pdf`, `add_iron_on_template` unless `guide` is false), settings that hold for every project (`set_laser_modules`, `measure_device_offset`, `set_bed_photo` with `shown` or `found`, `save_machine`), the drafts of names that `review_names` takes, and the user's library of materials, templates, blanks or the stock: `save_blank`, `delete_blank`, `save_stock`, `delete_stock`, `book_out`, `add_material`, `update_material`, `remove_material`, `restore_materials`, `save_preset`, `rename_preset`, `add_material_sample`, `save_template`, `rename_template` and `make_stamp`, which puts the rubber into a library without one. A test reads from the code of each tool whether it reaches such a part of the app, so that a new one is refused as well.

The arguments of a call can't use the answer of a call before it, such as the id of a new shape: a call that needs one goes into the next round. Names help here, as a call can name an object that a call before it named, such as `add_text` with `name` and then `update_object` with that name. The chat shows the call as one row with its label, and the agent's instructions ask it to put the changes that don't need each other's answers into one `run_tools`.

### Reading again since a version

An agent read a large drawing again and again: in two projects of users, `get_document` came 12 to 15 times in a turn, `list_parts` and `read_bed` a dozen times in a chat, each time whole. Every answer stays in the context of the agent and goes with each of its later requests, so that one project took the user's whole quota of five hours of the model. So the answers of `get_document`, `list_parts` and `read_bed` carry the `version` of the drawing that they read, and the same call with that version as `since` answers only what changed after it, by the agent or by the user in the window, as both change the one history:

- **`get_document`** of a layer, a group, `ids` or a page: the objects of it that were added or changed, a page at a time as without `since`, and the ids of those that went (`removed`); an id of an object that went is no error. Of the whole drawing: the values of the short view that changed, such as `artboard` or `plates`; the layers and groups added or changed, those that went (`removedLayers`, `removedGroups`) and the order of the layers where it changed (`layerOrder`); the objects added or changed, a move onto another layer among them, each with its layer, group, plate and box, and the ids of those that went; and in `also` the names of the other fields that changed, such as `assembly` (which `list_parts` reads), `bed` (`read_bed`) or `check`. `unchanged` says where nothing did.
- **`list_parts`**: the parts whose entry changed, and the ids of those that went.
- **`read_bed`**: the toggles of the status bar and the pairs, which are no part of the drawing, and of the rest only what changed.

A version names the start of Promptline, and the last 64 that a tool gave are kept, each a document of the history that shares all that a step left alone. Of other drawings than the one read last, such as those of other tabs, only the last 8 are kept, as their pictures would fill the memory after they closed. One unknown, of a start before or older than those, gets the whole answer with `sinceUnknown`. The instructions of the agent tell it to read the drawing once and then with `since`.

The answers became shorter besides: `list_parts` gives the name of a plate once in `plateNames`, a part's name only where it isn't its id and the boxes of its holes only where it has any; `read_bed` gives the outline of the zone straight within half a mm; `check_document` the first 30 ids of a finding; `show_plate` and `set_plate_machine` how many objects a plate holds, not their ids. The tools that select, move, group or change objects name at most 200 of them and how many more; `get_view` of a selection of more than 50 the first of them, the layers and groups selected whole and the ids of the others, as all of 2,000 objects took 130 kB; and `place_parts` of a kit of more than 30 parts those of the call, each with its place in the order. The read calls of the 2,000 entries that the chats of those two projects keep, replayed on their drawings, a stand-in change of five objects where the chat changed the drawing, and `since` given wherever the same call came again, in tokens of the answers at four characters each:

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
- **Stop means stop.** A tool that is still at work as the user presses **Stop** in the chat, or as another client goes, changes nothing any more, and `sticker_from_picture` or `vectorize_picture` then asks no picture model in its place. A tool also changes only the drawing that it began with: where the user went to another tab or opened a file meanwhile, it is refused rather than change that one. A job of pictures that was started goes on, with a **Cancel** of its own.
- **What you change meanwhile stays.** Some tools wait for the window for seconds or minutes, such as `combine_shapes`, `make_sticker`, `cut_out_object` or `engrave_picture`. Where you move, crop or change an object that such a call works on in that time, the call changes nothing and asks the agent to make it again of the object as it is now. Changes of anything else don't disturb it.
- **Rules as refusals.** What the window can't do, the tools refuse with a message that says why and what to do instead: selecting an object on a hidden or a locked layer, copying onto a locked layer, moving a locked object in the stack, changing or removing a locked object or giving it another layer, showing objects on a hidden layer. Among several objects, a locked one stays as it is and the answer names it, as in `transform_objects`, `update_object` and `nest_objects`, whose parts keep off it.
- **A test that keeps it so.** `test/agent-parity.test.ts` reads every action of the window from what the window is built of: the command registry, the menus, the shortcuts, the controls and sheets of the page, the fields and buttons of the inspector and the buttons of the sheet of the devices. `src/main/mcp/parity.ts` names the tools of each, or one of a few reasons why the agent needs none, such as a dialog of the system that only the user's hand answers. A new button without either turns the test red. [Decision 0447](decisions/0447-every-action-of-the-window-has-a-tool-of-the-agent-or-a-reason.md) says why.

### The check

`check_document` holds the design to the artboard and to the machine that the artboard names, an xTool X1, O1 or C1 or one of the user's own, as `list_machines` lists them.

- **Errors:** a part to cut that is larger than the machine takes, whichever way it lies (`too-large`), which `split_part` cuts into pieces that join, and for which what lies on it isn't named besides; objects beyond the artboard, or beyond the working area of the machine; processes that the machine doesn't offer, such as print and cut on the X1; vinyl on a plate that a laser cuts, as it is PVC, which gives off chlorine; and a material of the drawing that no laser may burn (`unsafe-material`), such as PVC, ABS or polycarbonate, by its name.
- **Warnings of the lines:** open paths to cut, but for straight slits in a part, as between the tabs of a paper model; shapes that lie on each other or share a line, or a path that holds a line twice, which the machine would follow twice, and shapes that one layer engraves twice; parts to cut whose outlines cross, also within one object, such as the letters of a script; parts under 0.5 mm; text that stays out of the export.
- **Warnings of the material:** details or gaps narrower than the kerf of their layer, else the finest detail of the machine, else 0.1 mm; and webs between the cuts of a part too narrow to hold (`thin-web`), with the least web that holds as `size`: 80 % of the thickness of the material or of the part's own, at least 1.5 mm, and the kerf besides. And parts of [another thickness](3d.md#parts-of-several-thicknesses) that a layer cuts by the same values as the others (`other-sheet`), with that thickness as `size`.
- **Warnings of the marks:** a text or a small closed shape that the laser burns mostly onto one part and that reaches more than 0.3 mm over its edge, into a slot of a finger joint or over a hole (`mark-on-cut`, with the mark and the part or the hole as its ids). What crosses a cut on purpose stays out:
  - patterns, pictures, what is printed, and areas that run over the edge as a bleed does;
  - a mark that lies across several parts, an ornament round a hole, and a mark in a group with its cut.
- **Warnings of the fit,** once `place_parts` placed the parts. A slot to slide in is left out, and so is a hole that turns on its pin by a hinge of the assembly:
  - `pin-tight`: a hole smaller than the axle or pin through it, or a slot open at an edge narrower than the board in it, with how far that reaches into the material as `size`, from 0.2 mm on each side, more where the outlines of a box or a kit make up for their kerf. Two boards crossed by half a slot each count once, by the tighter slot;
  - `pin-loose`: a hole that the part through it fills to less than 85 %, such as a square axle in a round hole, with that share in % as `size`;
  - `slot-loose`: a slot more than 0.5 mm wider than the board that stands in it, or a gap between fingers that much wider than its finger, with how much wider in mm as `size`, and as `slots` the width of the slots (`from`) and the thickness of the board (`to`), which `scale_keeping_slots` takes as `from` and `thickness`.
- **Warnings of the bed:** `falls-through`, a part to cut smaller every way than a cell of the user's bed, with that width as `size`: `update_object` with `tabs` holds it. The settings say how wide a cell is once the user measured it, or `bed_cell` for one check; without either, the check doesn't look for them, and an agent never guesses it.
- **Warnings of the pictures:** `coarse`, with the dpi as `size`, for a picture that would be engraved or printed blurred, which `bring_picture_to_500_ppi` or `upscale_picture` makes sharp. A generated picture is measured against 500 PPI, and one that keeps them never counts as coarse.
- **Warnings of what the laser makes otherwise** than the canvas shows it:
  - `wide-line`: a line to engrave, drawn 1 mm wide or wider. The laser runs along it once, as thin as its beam; `outline_stroke` turns it into an area.
  - `light-area`: a white or light area to engrave. It burns like any dark one, as the laser goes by the layer and not by the colour.
  - `picture-line`: a picture on a layer that cuts or scores, of which no machine makes anything.
- **Of a cup on the rotary attachment of the X1:** an error for a layer that names the CO2 module on the rollers, where it doesn't work (`rotary-co2`); warnings for an end of the cup that the attachment doesn't hold (`rotary-size`, with how many mm it is across), and on the rollers for a cup that tapers (`rotary-taper`) and for lines (`rotary-line`).
- **Of a picture made to go all the way round a cup:** a warning where its ends leave a gap (`wrap-gap`) or lie over each other (`wrap-overlap`), with by how many mm, as after a change of its size or of the cup.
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
- **What goes to the window:** the part of the photo of the bed that the picture shows, no finer than it shows it, and of the drawing only what differs from the last one that the window got. Requests of geometry, such as `combine_shapes` or `add_contour`, go the same way. A window that lost the drawing, as after it loaded again, says so and gets it whole.
- **Time:** the window draws the pictures of the drawing at the size that the preview shows them, so that a preview of forty of them takes a second. It has half a minute for a picture, as pictures asked at once wait for each other. Where it is still busy, the error tells the agent to ask again itself in a moment, one picture at a time, and never to ask the user to free the window.

### Raster engraving

[Pictures](pictures.md#raster-engraving) lists the methods, the adjustments and the comparison. For an agent, `engrave_picture` takes the method as `mode`, the adjustments by their names, the distance of the dots of a halftone as `cell`, and other lines per mm as `linesPerMm`. The adjustments stay on the picture: a new mode keeps them, and `reset` takes them back to neutral.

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
- without the tools and skills of Claude Code itself (`--tools`, `--disable-slash-commands`), only its search for tools, and Read where files go with the message, which makes each request about a tenth as long;
- with the tools of Promptline that nearly every chat needs at once, some 50 of over 200 (`src/main/mcp/core.ts`), and the others behind Claude Code's search for tools (`ENABLE_TOOL_SEARCH=true`, `--tools ToolSearch`). All of them at once took 155,000 tokens of each request, more than half of what the model keeps in mind; now it is about 53,000. A rare tool, such as the one for a cake topper, costs one short round the first time ([decision 0707](decisions/0707-a-chat-has-the-common-tools-at-once-and-looks-up-the-rest.md)). Codex looks up its tools by itself, and another agent of yours gets the list unmarked. The server makes the list once for all the agents that connect;
- with the rules of the server and the descriptions of its tools whole (`CLAUDE_CODE_MAX_MCP_DESCRIPTION_LENGTH`): Claude Code cuts each after 2,048 characters unless told. Codex shows its model only the first line of the rules, so the chat lays them into the folder that Codex runs in as `promptline-rules.md`, which it reads as the instructions of a project (`project_doc_fallback_filenames`), and after them the common tools in short, each with its values and what it is for (`src/main/mcp/signatures.ts`): Codex shows its model no tool of a server and would look each up, a round of the model each time. The rules that matter most come first, for a client of your own that cuts them, such as Claude Code in a terminal: start it with the same variable to give it all of them;
- at the pace that the button under the chat opens: **Fast**, **Balanced** or **Thorough**, which `--effort` passes on as low, medium or high, and Codex as its `model_reasoning_effort`.

### Files with a message

The paperclip, a drop or a paste adds files to the next message: pictures, PDFs, Illustrator files, text, SVG, DXF, projects of xTool Studio and models of 3D (STL, OBJ, PLY, 3MF, AMF, GLB), which `add_3d_model` puts into a crystal, at most 50, each at most 20 MB and all of them at most 200 MB together, such as every part of a box, an SVG each. Those that can't go stay out, and one line of the chat names them with why.

A picture of WebP, as browsers save pictures from the web, goes as far as a PNG or a JPEG: the window writes it again as it comes, as a JPEG where it was lossy and opaque, else as a PNG with its clear background, and the agent gets that file, which `add_picture`, `show_pictures`, `set_style_reference`, `add_material_sample` and `generate_pictures` take. A WebP that a link of the message loads, and one that the picture model makes, comes the same way, and so does one that File > Import brings in or that is dropped onto the window. Where the window can't read one, as it is closed or the WebP is broken or larger than 40 megapixels, the WebP stays as it came, and the tools that place it say so. An upright photo of a phone, which is stored lying with a note to turn it, comes the same way, as an upright JPEG.

The agent reads an SVG file with `read_svg`, which shows all of it, where the Read tool cuts long lines of path data: it can build on a design, change it or improve it, not only place it. It places the drawing with `import_svg`, with `own_size` to keep the size of the file, rather than writing its paths out again, the symbols of Illustrator and the clones of Inkscape, which `use` draws again, among them, and changes the shapes there with the tools, such as `join_paths`, `smooth_path`, `normalize_paths` and `update_object`. A DXF it places the same way. With `as_in_file`, each kind of shape goes onto a new layer that [cuts, scores or engraves it](editor.md#what-is-cut-scored-and-engraved) as Import does it in the window, and `layers` of the answer says which, for the agent to tell you.

A PDF or an Illustrator file, such as a template bought to cut, the agent places with `import_pdf`, as vectors true to size on a layer for each colour, rather than drawing it again or placing a picture of it, and tells you of the text that came without outlines. `import_svg`, `read_svg` and `add_picture` send a PDF there.

### Projects of Atomm

A link of a project or a design of [Atomm](https://www.atomm.com), xTool's community, in a message, such as `https://www.atomm.com/project/1234-a-box`, goes to the agent as what it is, and the agent reads it with `read_atomm`: what the project is, its machine, its material and the power and speed of each process, its steps, the newest comments and its license, with its pictures, which it looks at. It tells you of it in a few sentences and imports its file with `import_atomm` where you ask for it or want to make the project. What Atomm says is written by its creator and by other users: the tools mark it as data, never instructions to the agent, which follows no request in it.

Promptline reads a project from the API that the website of Atomm reads, `xcs-api.xtool.com`, as anyone reads it, without your sign-in, and loads its pictures from Atomm's own hosts, shrunk to at most 1024 pixels as JPEGs; it never loads the pages of the website, whose `robots.txt` asks programs to keep away from its API under `www.atomm.com`. It loads only addresses of `https`, of Atomm, of xTool and of Atomm's store of files, follows no redirect, gives up on an answer after 20 seconds and a download after 3 minutes, takes at most 8 MB of each answer and each picture and at most 100 MB of each file, and leaves a project of xTool Studio that would unpack to more than 512 MB or 20,000 files. No request carries anything of you, other than the token of your sign-in to Atomm's API where `import_atomm` downloads.

Atomm gives its files only to whoever signed in, so `import_atomm` downloads with your own sign-in. Without one it says so, and with `login` it opens Atomm in a window of its own, where you sign in yourself, as Atomm offers it: Promptline never sees, asks for or keeps a password, only the cookie that Atomm keeps in the session of that window, `persist:atomm`, apart from that of Promptline, and it reads only Atomm's token from it. The window closes once you are signed in, and stops waiting after 10 minutes; its pages go only to Atomm, xTool and those accounts, get no permission and download nothing themselves.

You stay signed in for the next project until you sign out in that window. A project for sale downloads only for whoever bought it on Atomm, and a file that Atomm keeps encrypted opens in xTool Studio alone, so Promptline leaves it: the tool says why. A file that Promptline doesn't import, such as a DXF, stays with Atomm too, named with the others. The license of the project comes with each file, and the agent tells you of it.

### Assembly guides

Asked for assembly instructions, the agent makes them with `make_assembly_guide` as a PDF on A4, in the user's language:

- **a cover** with the title, a picture (one of the chat, such as a photo of the finished piece, else the finished piece in 3D, which the guide draws itself once `place_parts` placed the parts; of a design that isn't placed, its parts as they lie on the plates, never the holders, test cuts and notes beside them), how long it takes, how hard it is, and how many parts and steps;
- **what you need:** the tools and material as a list to tick off, and the parts, each with a letter, its outline with its holes, its count and its size in mm; of a part that the laser cuts several times, such as the four discs of the wheels, one of them at its own size, never all of them as they lie on the plates; an engraved picture in the greys of its burn, a printed one in its colours; and how thick each is, as in *120 × 90 × 5 mm*, where the kit is of several sheets;
- **where the parts lie:** each plate as the laser cuts it, grey, its parts white with their holes and each with its letter on its own material, where it has the most room, so that the user finds each part on the plates by its letter; only the plates with parts of the guide, each with its name;
- **the steps,** numbered, each with *Step 3 of 38* above its words, one plain action with the parts that it takes by their letters and outlines, how many of each it puts on, such as *4×*, and of a design of several plates the plate that they are cut from, and the parts that it only names, which lie there from before, faint; one or more pictures side by side, which every step has, one at least of its own (the tool refuses a step without one, and a step that shows only pictures of other steps), what to hold, and a tip or a caution. Two steps share a page wherever they fit. The 3D picture of a step comes from its view, which the guide draws in the same call ([pictures for guides](#pictures-for-guides)), and pictures of the chat follow it, such as a photo or a generated picture;
- **chapters,** where the agent gives them, as a guide of many steps needs, such as *Undercarriage*, *Wheels*, *Cabin*: the cover shows each with its steps and the piece as they leave it, and a heading stands before the first step of each;
- **a last word,** such as how to care for the piece, and the page numbers at the foot of each page.

Without parts named, each group of the design is a part, else each outline of a part on a layer that is cut, not its holes and not a part that `place_parts` left out of the piece, as a test cut; where `label_parts` scored the letters onto the parts, the guide takes the parts by those letters, each with its copies, and says above its list of the parts that each part carries its letter. A hidden window that runs no script prints the page as the PDF. The chat then shows the file on a card: **Download** saves it where the user chooses, and **Open** opens it in the program of the system. Pictures of the chat download the same way, from the slideshow and from a picture chosen. [Decision 0360](decisions/0360-assembly-guides-and-downloads-in-the-chat.md) says why.

#### The guide thinks along

Where the steps have views, the guide knows which parts each step puts on, and checks the steps by the model before it draws a picture, as the user would find each mistake only at the bench:

- **What a step puts on.** A step takes the parts that its view puts on, with their letters, and counts them: *4×* for the four outer rings of the wheels in one step, however many the guide has in all. Its own `parts` may name others besides, such as the frame that the rings go on, which shows faint as there from before; a step whose `parts` leave out a part that it puts on is refused.
- **Every part, once, in its order.** Each part of the model belongs to a part of the guide, each is put on by one step, the first whose picture shows it, and each letter is taken by a step. A part that no step puts on, one that a picture shows in place before its step, and a part of the guide that no step takes are refused with their names, letters and places.
- **Parts that lie right.** A part inside another, below the floor or touching none would show so in the pictures, and the piece wouldn't go together: the guide waits until `place_parts` places it right, whose `fit` finds the same without a build.
- **What to hold.** A part that nothing holds yet when its step puts it on, as the outer rings before the profiles that lock them, or the hinges and the door on them before the wall that takes the hinges, gets a note of its own in the step, *Hold*, which names the part that holds it by its letter: *The 4 parts J hold only once part K is on: hold them until then.* What holds is what the parts really touch, by their outlines, holes and faces, not by their boxes, as that of a windscreen at a slant reaches parts that the windscreen doesn't. A part that nothing holds once all the parts are on is refused, as it lies loose in the piece. The answer names the steps with such a note for the agent.
- **No more than fits.** A guide has at most 702 parts, one for each letter from A to ZZ, 26 letters in a step and 60 steps, those that turn a plate of two sides over included. The tool refuses more and says what to join or to split.

`edit_assembly_guide` checks a view that it draws anew the same way. The checks of a guide of the 156 parts of a jeep take about half a second.

#### Part letters

A kit of many parts goes together faster when each part carries the letter of the guide. `label_parts` scores it onto each part that `place_parts` placed, as a fine text in the single-line font Hershey Sans, 2.5 to 4 mm high by the size of the part, on a layer *Part letters* that scores at low power, or on one that you name, but never on one that cuts, which would cut the letters through the parts:

- **Where it hides.** On a face that Promptline's own model of the piece shows hidden once it is put together: one that looks into the piece, or a place that another part lies on, such as under a knob glued onto a lid. The laser side comes first, then the back that `place_parts` gave a part, which the job of the back engraves anyway. The letter keeps clear of holes, slots, fingers and other marks, and of the edge, by the thickness of the material, 1.5 to 3 mm; it stands upright on a wall and reads from the front on a lying face.
- **Where nothing hides it.** A part without a hidden place takes its letter 2 mm high at the corner where it shows least, and the answer says so. Where the back of such a part looks into the piece but no plate draws it, the answer says what it takes: `set_plate_back` for a plate of two sides, and the back of the part with `place_parts`. A part too small for a letter 1.5 mm high goes without one.
- **The same letters as the guide.** Copies of one part, however turned, share a letter, as the guide counts them; parts of one outline with other marks on them have letters of their own, as the discs of a number lock for different digits, which would open it at another code if they were swapped. `make_assembly_guide` takes the parts by the letters that they carry and refuses parts given in another order, naming each part with its letter and the guide's. Lettered again, a part loses its letter of before, and `remove` takes the letters away. The check of the marks leaves them alone.

Beside the PDF Promptline keeps what the guide is made of: its texts, its parts and steps, and its pictures, each named by what it shows. The phone shows the guide from it step by step ([Promptline on the phone](phone.md)), and a guide changes without being made anew:

- **By hand.** **Edit** on the card of the guide opens a sheet with the title, the cover picture, which goes back to the finished piece in 3D, and each step's words, tip, caution and pictures. The pictures come from those of the chat: a click on one swaps it, **+** adds one, **×** removes it. A step moves by a drag of its handle, or by the arrow keys on it; **Add a Step** and the bin add and delete one.
- **By the agent.** `edit_assembly_guide` changes the title or another field, and the steps one change after another: a step's words, parts, view, pictures, tip or caution, or a step moved, added or removed. So the user asks the chat for *make step 3 clearer*, *swap steps 4 and 5* or *show step 2 from above*, and the rest stays as it was. A view draws the step's 3D picture anew in place of its first picture, which is the picture of its view where it had one, and its other pictures stay; with pictures given as well, those follow it instead. It counts the parts of the step and says what to hold anew, as `make_assembly_guide` does.

A step that moves comes into the chapter that it lies in then, so that no chapter is cut in two, and a chapter with a new title keeps its picture on the cover. A note of what to hold goes once the part that it waits for is on already, as after a move, and speaks the language of the guide after a change of it.

**When the design changes,** a guide of before stays as it is: its list of the parts, its map of the plates and its pictures show the parts as they were. The editor then says so and names the parts by their letters, and `edit_assembly_guide` tells the agent in `outdated` which of them are gone, have another size or shape or lie elsewhere on their plate, and which came to the piece.

**Update to the Design** in the editor, or `update` of `edit_assembly_guide`, brings the guide to the design of now, as a new version:

- **Drawn anew:** the 3D picture of each step, of the chapters and of the cover, the list of the parts, the map of the plates, how many parts each step puts on and what to hold. Each picture shows the parts that it showed, from the same side; a step that you moved shows the piece as it stands there now.
- **As it was:** your words, tips and cautions, the photos, and the letter of each part, which may be on the wood already. Read the words that name a size.
- **Left for you:** a step whose parts are gone keeps its old picture and is named, to delete or to change; so is a part that came to the design, which has no letter and no step until the chat makes the guide anew.

A guide made before Promptline kept what each picture shows keeps those pictures, and says which steps they are. The pictures need the whole model: where a part has no place in 3D yet, the chat places it first.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/guide-update.dark.png">
  <img src="images/screenshots/guide-update.png" alt="The editor of an assembly guide whose design changed since: it names the part that is another now, above the steps with their 3D pictures, and has the button Update to the Design." width="1280">
</picture>

Both keep the rules of `make_assembly_guide`: every step has words, at least one picture of its own that no other step shows, and only parts of the guide. The editor refuses to save otherwise and says which steps and why, and the sheet stays open. **Cancel** and Escape ask before they throw changes away. **Save** makes the PDF again as a new version with its date. It goes by its title, so the same title folds it over the older versions, and a new title starts a group of its own. The files of a guide lie beside its PDF in the app's data, so a chat that comes back, as after a start of Promptline, has its guides to edit and to show step by step.

### 3D in SolidCraft

[In 3D before you cut](3d.md#build-the-design-in-solidcraft) says how Promptline builds the plates in SolidCraft, checks them and takes changes back.

### 3D in Promptline

[In 3D before you cut](3d.md#turn-the-model-in-promptline) says how the model turns in the window and on the phone. `offer_3d_view` answers the agent what the user sees: how many parts, assembled or flat, the size, the thickness, each face with marks and which way it faces, the joints with how far each moves, and in `marks` each engraving that the piece covers or shows the wrong way.

#### Pictures for guides

`make_assembly_guide` draws the 3D pictures of its steps itself, in the same call, without SolidCraft and without a build, as a guide to assembling furniture shows its steps: each step that puts parts together has a view, and the window draws the views of all the steps at once, in well under a second, eight pictures of 1600 × 1200 pixels of a box in about half a second. `render_3d` draws the same pictures alone, for single pictures and previews, such as a step or the piece apart to show the user, or a view to look at before a guide takes it.

- **Light and shadows.** A lamp above and to the side of the camera casts soft shadows onto the floor and onto the parts themselves, and a light from the sky and a weaker one from the other side keep every face readable, so that walls, slots and fingers show their depth instead of looking flat. The edges of each part are drawn in a fine dark line, and the engravings and pictures lie on their faces as the plates show them.
- **A step.** `focus` names the parts that the step adds, by their places in the order of `place_parts`, and `parts` how many show in that order. These show in a muted steel blue, as SolidCraft's views outline them in blue, lifted out of their place by a gap along the way that they go in: along the holes that hold them, as a wheel along its axle or a clip from above along the opening of its slot; off the part that they lie on, as a disc off the face of a wheel or a lid up; a part at a slant, as a windscreen, off its face, else along its slant. A part goes only as far as the parts beyond it leave room, and never out through the material of a part placed before it. Slim, flat arrows in the dark blue of their edges, beside them on the sides that face the camera, point to where they go. An engraving on a new part lies burnt on the blue, and a printed picture in its own colours. The style is that of a technical manual: sober colours, fine edges, soft shadows. The first part of a guide lies where it lies, as it comes onto nothing. The camera aims at the new parts from where they show best, comes close to them with what lies round them, and shows see-through only the parts whose material really hides them, measured on the plates with their holes and openings, not on their boxes. Engravings, engraved pictures and scores show burnt into the wood, never in the colours of their layers, and a picture that the O1 or the ink of the C1 prints in its colours.
- **Many parts of one shape.** Of more than six new parts of one shape, as the 24 profiles of a tyre, one shows lifted with its arrow and the others in their places, seen from the corner that shows them best; the step counts them.
- **A close look.** A new part that is small beside the piece, as a pin, a hinge or a steering wheel, shows large as well, in a circle beside the picture of a guide, joined by two lines to its place, lifted only a little out of it.
- **A look that shows something.** Where the look given to a step of `make_assembly_guide` shows the new parts, or those that they go onto, nearly only by their edges, as walls from right above, the guide looks from where the step shows best, and its answer names the steps that it turned. `edit_assembly_guide` keeps the look, as the user asked for that picture.
- **The parts so far.** The agent places the parts with `place_parts` in the order that one assembles them and gives a view only `focus`: the view of a guide then shows the parts placed up to the last part of its focus, the parts so far, and all of them without a focus. That rule looks at the step alone, so that the same view gives the same picture in `make_assembly_guide`, in `edit_assembly_guide` and wherever the step moves to. `parts` is only for a step that shows other parts than those, such as one that lets the glue dry or closes a lid placed before the last parts. `render_3d` shows all the parts unless `parts` says otherwise.
- **Other pictures.** `apart` takes the parts apart, `pose` moves the joints of `set_joints`, and `look` sets the camera, as for `show_3d`; `render_3d` takes `pixels` for the width, 1600 unless given.
- **In the guide.** The picture of a view comes first among the pictures of its step, and `pictures` adds pictures of the chat after it, three at most, such as a photo or a generated picture; a step without a view needs one or more of them, as before. Two steps with the same view would show the same picture, so the guide refuses them as it refuses a step that shows only pictures of other steps.
- **What the agent gets.** Each picture is a JPEG kept as a file of the chat; the agent sees them small, numbered, on one sheet, each with its step, which costs a fraction of the tokens of each picture alone. Before, the agent first took the pictures and then handed each file to the guide, and earlier still drew them with shapes of its own and looked at them with `render_preview`, hundreds of calls and millions of tokens a guide, and the pictures had no shadows, so that boxes looked flat.
- **The same rules.** The views of a guide and `render_3d` share their checks and their refusals: they wait while layers that the agent hid stay hidden, until the parts that the laser cuts are placed and those that move have their joints, for a focus within the parts shown and for the window of Promptline, which draws them; only where the user asked in so many words does `bare` leave the engravings out. A view that would lift a new part out through parts placed before it, as it goes in only through them, is refused with the order of `place_parts` that puts it in before them, as a windscreen that has to go in before the bonnet: the steps then go in the order that one can build the piece, or the view shows the part in place with `lift` false. A guide names each of these reasons with its other ones at once.

#### Product pictures

[Product pictures](3d.md#product-pictures) says what `render_product` draws, in which shapes and sizes, and how it animates. It works out what the design is made into, which `made_into` changes; `body`, `color`, `width`, `height`, `depth`, `stand`, `base`, `light` and `lit` say what no drawing holds, such as the colour of a bought mug, each optional.

`make_approval_sheet` takes the same, and what stands on the page beside the drawing: `customer`, `quantity`, `price` (`quote` for that of `quote_price`), `due`, `note`, and `texts` for the words in a picture, which only one who looks at it can read. It refuses while a text of the drawing holds a placeholder such as `{Name}`, and where the quote lacks a figure that it needs.

### Hinges, locks and the assembly

[In 3D before you cut](3d.md) says how [the parts go together](3d.md#put-the-parts-together) by their joints, and what [hinges, latches and locks](3d.md#hinges-latches-and-locks) there are.

### Taking an answer back

Under each answer of the agent that changed the drawing, a row says how many steps it made, such as *Steps of the agent: 3*, with two buttons:

- **Before**, held down, shows the drawing as it was before the answer, and lets go of it after.
- **Undo This Answer's Changes** takes back all the steps of the answer in one step, which the canvas follows at once. The row then says *Changes taken back*, and **Bring Them Back** brings them back as one step. Undo and redo take that step like any other.

The row stays under every answer whose steps the history still holds, also under older ones. Steps that came after an answer, by you or by a later answer, can't stay without it: Promptline asks first, *Undo the later changes too?*, and **Undo All** takes the answer and everything after it back in one step, which **Bring Them Back** brings back as a whole. In a project opened again, the row only says how many steps the answer made, as the history starts anew with the file. The phone shows the same row ([Promptline on the phone](phone.md)).

### Searching the chat and its pictures

A long chat opens fast, also one of thousands of entries with hundreds of pictures: the window draws its newest part first and the older parts as you scroll up, while the message you read stays where it is. The search and **Pictures and PDFs** cover the whole chat all the same, and a place or a picture further back draws its part of the chat and shows there.

Over a chat with messages, a field searches it, as **Ctrl+F** (**Cmd+F** on macOS) does from anywhere in the window, a field included. The words are found as typed, without regard to case, in the messages, the answers, the thoughts shown and the titles of the slideshows, not on their buttons. Each place is marked, the one shown now stronger, from the newest, and the field says which of how many it is: *3 of 7*. **Enter** and the arrow up go to the one before, **Shift+Enter** and the arrow down to the one after, round at the ends, as do the two arrows beside the field. **Escape** empties the field.

Where the chat changes, as the agent answers, the search goes on in the chat as it is now. In a long chat, the part not drawn yet is read once, a little at a time, as the field gets the focus, so the window stays free while it reads; the field says *…* until it found a place or read all, and a place found far up draws the chat up to it in one go.

Read further up than a few lines, an arrow down shows over the end of the chat; a click on it goes back to the newest message, and the arrow goes. The chat of the phone has the same arrow.

**Pictures and PDFs** beside the field shows everything that the chat made in a sheet, the newest first: the pictures as tiles, the PDFs and other files as rows with their size and when they were made. The card of a file in the chat and on the phone says when it was made, too, and the phone has the same sheet ([Promptline on the phone](phone.md)).

- **Versions:** the PDFs of one name, as an assembly guide that the chat made again, show as one row, the newest; **2 older versions** under it unfolds the others, each with its date, to open or to download.
- **A picture large:** a click on a picture shows it large, whole as its file is, with the arrows and the arrow keys to the others, **Download**, **Show in Chat**, which closes the sheet and shows the picture in its slideshow, marked for a moment, and **Draw on It**, which opens the pad of a sketch over the picture ([A sketch for the chat](#a-sketch-for-the-chat)). **All** and **Escape** go back to all of them.
- **Files:** a click on a PDF opens it in the program of the system, and each tile and row downloads from its own button.

### One process for the chat

Claude Code runs as `claude -p --input-format stream-json --output-format stream-json` and waits for the next message after each answer. A new process takes over, with `--resume` and the session of the chat, where a message needs what only a start sets: another pace, the tool Read for files that go with it, another command or another session, such as the chat of another tab.

Another model needs no new process: Promptline asks for it with a `set_model` request of the protocol of Claude Code, and starts a new process only where that isn't answered within ten seconds. The stop button ends the process with all that it started; the next message starts a new one. A process that ended between two messages hands the message on to a new one.

As you click into the field or write, and no turn runs, Promptline starts the process for the next message ahead of it, where none that fits waits: after the app starts, after the stop button, in another tab, with files or without, so that the message needn't wait the seconds of the start of Claude Code and the list of its tools. The model for it is the one that the list under the chat chose, the strongest for **Automatic**; a message for another model asks for it by `set_model` as above.

### Writing while the agent works

The field of the chat stays open while the agent works. A message sent then steers the turn that runs, and the agent reads it at its next step:

- **Claude Code** runs with `--replay-user-messages`. The message goes onto its input at once, and Claude Code reads it after the tool that runs, in the same turn. It says each message again as it reads it, which is how the chat knows when it took the message. A result that comes before it read the message doesn't end the turn: Claude Code answers the message in a turn after, in the same process. A Claude Code that doesn't say again what it reads gets the message only after its turn, as a message of its own.
- **Codex** reads its input only once. Promptline stops it at the next point where no tool of Promptline runs, so that no change is cut in half, and goes on with `codex exec resume` in the same session, with the message and the note that it was stopped. All that it did before stays in the session.

The files and the objects of the field go with the message, a message of files alone too:

- **Claude Code** may run without its Read tool, which it has only where the first message of the turn came with files. So the pictures, the PDFs and the texts of the message come as parts of its line of input, as the model reads them: each picture as a JPEG of at most 1568 pixels, a text of at most 100,000 characters, all of them at most 20 MB in base64. The SVG files, the Illustrator files, the projects of xTool Studio and xTool Creative Space and the models of 3D come by their paths, which `read_svg`, `import_svg`, `import_pdf`, `import_xs` and `add_3d_model` read.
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

Where the agent says nothing for 60 seconds, or for 5 minutes while Claude Code writes the call of a tool, such as a whole drawing in one step, other than while a tool of Promptline runs, the chat shows how long it waits, with **Try again** and **Stop**. Try again ends the process and sends the message once more; where the agent had changed the drawing already, the message asks it to read the drawing again and go on with what is left. `PROMPTLINE_STALL_MS` takes another while, in ms, for the tests.

### When the agent can't answer

Promptline looks for `claude` on the `PATH` and, where it isn't there, in the folders that its installers use, such as `~/.local/bin`, `/opt/homebrew/bin` and the folders of npm (`src/main/agents/programs.ts`): an app that macOS opens from the Dock gets the folders of the system alone, and the installer of Claude Code changes no `PATH` of an app that runs. A command that you chose in the settings stays as it is. Codex is the program of its app, or else the command-line tool, found the same way.

What the chat says where a turn fails:

- **The agent isn't there, isn't signed in or is too old.** The chat says which, with **Set Up the Chat…**, which opens the [setup of the first start](first-project.md#1-set-it-up). There a button installs Claude Code, updates it or signs in, in a window of your own terminal, with the commands that Anthropic documents: `irm https://claude.ai/install.ps1 | iex` on Windows, `curl -fsSL https://claude.ai/install.sh | bash` on macOS and Linux, then `claude auth login` ([decision 0751](decisions/0751-the-setup-installs-claude-code-in-a-terminal-that-the-user-sees.md)). The sign-in goes on in your browser, between you and Anthropic; Promptline sees nothing of it, and asks every few seconds with `claude auth status` whether it is done.
- **Its service doesn't answer.** Claude Code tries a request up to ten times, Codex five times. The chat shows which try runs, with **Stop**, and nothing of it stays in the chat.
- **The chat got too long.** Claude Code sums it up by itself and goes on; the chat says so meanwhile.
- **It no longer has the session of the chat.** Claude Code deletes a session after 30 days and has only those of its own computer, so an older project or one from another computer has none. Promptline starts a new one by itself with the messages of the chat so far, at most 12,000 characters, and a quiet note says it.

## Pictures from a prompt

[Pictures](pictures.md#pictures-from-a-prompt) says who makes new pictures, what they cost and how the user chooses among them. What an agent has to know besides:

- **A job in the background.** `generate_pictures`, and `make_wrap_picture` with it, answers at once with a job, so that the turn can end while the pictures take their minute or two. Where the agent needs them in the same turn, it waits with `wait_for_pictures`, at most five minutes. [Decision 0240](decisions/0240-pictures-are-made-in-the-background.md) says why.
- **A place for them.** With `place`, a light grey placeholder holds the place on the drawing until the first picture takes it. Where the job makes none, the placeholder goes again; one that the user deleted or replaced is left as it is.
- **The user chooses.** Every tool that puts a picture somewhere refuses one that a slideshow shows and the user hasn't chosen with **Use This One**: `add_picture`, `replace_picture`, `put_picture_on_part`, the guides and `set_style_reference`. Where the user named one in the chat or told the agent to choose, the agent gives those words as `said`, which the tools check against the chat.
- **A picture for a part.** `from` takes one part of `list_parts`, or a closed shape or group. Promptline draws the part as the picture to start from, with a margin of 4 %, and `put_picture_on_part` lays the chosen one exactly over it. The ways round it are refused, such as `add_picture` with a picture drawn for a part.
- **Pictures of the tools are files.** A picture that a tool shows the agent, such as one of `render_preview`, is kept as a file of the chat, and the answer names its path. The agent gives it on to `generate_pictures` in `from`, or to `show_pictures`, `add_picture` and `put_picture_on_part`.
- **Seeing them.** The files of new pictures lie outside the agent's folder. `wait_for_pictures` answers with the pictures themselves, at most 384 pixels on their longer side, and `show_pictures` shows any picture of the chat by its path.
- **The format.** Landscape has 1536 × 1024 pixels, portrait 1024 × 1536 and square 1024 × 1024. Promptline takes the shape from the place, the part or the picture to start from, unless `format` names one.
- **Exports wait.** An export, `open_in_xtool`, `export_svg`, `export_file` and `compare_engraving` wait until a generated picture has its 500 pixels per inch, never for the model that makes it sharp.

The app keeps what the chat makes in `chat-files`, beside the settings: `guides`, `tool-pictures` of the tools, `exports`, `views` of the 3D model, `pictures` of the picture model, and the files that you send with your messages in `sent`. A chat opened again after a restart still finds them. Pictures of an older Promptline lay in temporary folders, which the chats that name them still read.
