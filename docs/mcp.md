---
description: "How an agent, such as Claude Code in a terminal, connects to the MCP server of Promptline and draws in its document."
---

# Agents over MCP

While Promptline is open, it serves its tools over [MCP](https://modelcontextprotocol.io) at `http://127.0.0.1:47321/mcp`, on this machine only, as [decision 0005](decisions/0005-one-mcp-server-is-the-only-way-to-change-a-document.md) decides. Every call of an agent is a step of the history with the name of its client, which undo takes back like a step by hand, and the window draws it at once.

## The tools

| Tool | What it does |
| --- | --- |
| `get_document` | below 150 objects, the artboard, how many plates and, of several, the plate that the window shows (`shownPlate`), and the layers from the top, with their objects and groups; every property with `detail`. From 150 objects, or with `summary`, a summary: each layer and group with how many objects of which kinds it holds and its box in mm. `layer`, `group` or `ids` list objects a page at a time (`offset`, `limit`, `next`), each with its layer, group and box; `fields` picks properties. Pictures come as their type and size in bytes and pixels, never their pixels; path data over 20,000 characters only where `fields` names `d` |
| `get_feature_tree` | the parameters and the parametric objects in the order they are made, each with what it depends on |
| `render_preview` | a picture for the agent, small unless asked: the artboard, or of several plates the plate that the window shows, some objects, or a region up close, as drawn, in outlines, in its material or as lasered, as [previews](#previews) say |
| `check_document` | what xTool Studio would get wrong, as [the check](#the-check) lists it, each finding with its places in mm and their keys; also the length of the paths by process |
| `acknowledge_findings` | findings left as they are, by their keys or by a kind and objects, so that the list and the agent no longer see them; with `restore`, shown again |
| `reserve_area` | an [area kept free](check-and-chat.md#areas-kept-free), never lasered and taken by the check and the nesting, such as under a clamp: objects, a rectangle in mm, or the holders that the photo of the bed found (`holders`: `true` for each one not yet kept free, or their numbers), a turned rectangle each, 2 mm larger |
| `measure` | the box in mm of objects, groups or layers by their outlines, not by the handles of their curves; with `diameter`, the diameter of the round part of each, the circle that fits its largest outline, such as a bauble without its hanger, and how round it is; several also as one box, two also how far apart they are, outline to outline and middle to middle, and whether they overlap; with `free`, the largest empty rectangle of a plate, the rest of the material |
| `add_dimensions` | dimension lines for the user to see, the width above and the height to the left, as helpers on a layer of their own; returns the box that they measure |
| `set_guides` | the guides of the rulers, vertical at x or horizontal at y, which moves and new shapes snap to |
| `export_svg` | the SVG that File > Export writes for xTool Studio (which also writes DXF and PNG); with `ids`, only those objects, as Export Selection; with `save`, the user saves it in the dialog of File > Export |
| `export_file` | a file of the drawing for the user, as File > Export writes it but without its dialog: an SVG or a DXF in mm, or a PNG at 300 dpi as the window draws it; of objects, groups or layers alone, a PNG cut to their box. The chat shows it on a card with **Download**, as an assembly guide; objects on a hidden layer are refused |
| `add_shape` | a rectangle, an ellipse, a path, or a parametric polygon or star that keeps its numbers, in mm, on a layer, with a fill, a stroke or a gradient |
| `update_shape` | the numbers of a polygon, a star or a living hinge changed as its fields in the inspector change them, its outline drawn again; numbers that it doesn't have, or can't be drawn from, are refused, and so is a locked one |
| `duplicate_objects` | copies of objects as one step, as Duplicate, Copy and Paste or Paste in Place do: 5 mm off unless `dx` and `dy` say, on the layer of each original or on the layer named; a locked layer to put them on is refused |
| `stack_objects` | objects to the front or the back of their layer, or one place forward or backward, as Arrange does; locked objects and a call that moves nothing are refused |
| `add_text` | a text in a font (Inter unless given) and a size of font in mm, or as high as its capitals are to be (`capHeight`), which goes out as its outline; in a single-line font as strokes on a layer that scores |
| `add_code` | a QR code of a text or a web address, a Wi-Fi network or a contact card, a DataMatrix, a Code 128 or an EAN-13 as one filled path, its dark modules merged into few closed outlines, in a size in mm with its quiet zone, a level of correction for a QR code, the text under a barcode, inverted where asked; the path keeps the code, so that a double click opens its sheet again, and with `id` the call changes it |
| `search_icons` | the icons of the library, the free icons of Lucide, that fit words in English or German, such as `heart` or `Herz`, the best first; the popular ones without words |
| `add_icon` | an icon (`icon`) by its name or a word, as the area that its lines cover: a filled path to cut or engrave, 30 mm unless given, on a layer, in the middle of the plate that the window shows unless placed, named `name` or as the icon; a search of several words that no icon fits all of takes one that fits some |
| `list_templates` | the user's own templates of the library, each with its fields: the placeholders of its texts, such as `{Name}`, and its parameters that are numbers, with their values |
| `insert_template` | a template by its name, as one step: its texts with the words given for their placeholders, its parameters with the numbers given, onto the open layers of its processes as a group named after it, where it was or at `x`, `y` |
| `save_template` | objects, or the whole drawing, kept as a template of the library under a name, in place of one of the same name; for every project |
| `start_variants` | two or three variants of a design side by side, as one step: the objects named, or all, are A on the artboard, and a copy of them each of B and C to its right, named with its letter, such as `Frame B`; the user picks one with a click |
| `put_in_variant` | objects moved into the place of a variant, from the artboard or another variant |
| `pick_variant` | keeps the variant that the user chose, such as "take B", on the artboard, and removes the others, as one step |
| `list_fonts` | the fonts that a text can take: Inter, the single-line fonts to engrave as lines (Hershey Sans, Hershey Script, EMS Readability, EMS Allure), those that the document keeps, and those of this computer |
| `update_object` | the place, size, path, words and size of a text or the height of its capitals, style (fill, stroke, gradient), name, process, formulas or whether it only helps of an object; `left` and `top` place the box of what it draws, `x` and `y` the origin of its transform; `width` and `height` size that box for every kind, one alone keeping the proportions except of a rectangle; with `ids`, or the id of a group or a layer, all their objects as one step: the box of them all placed and sized as one, the style, process, lock, helper and tabs to each, the corner radius and the radii to the kinds that have them, the rest named as skipped |
| `transform_objects` | scales objects, groups or the objects of layers by a factor, to a width or a height, or to the diameter of their round part; mirrors them and turns them by degrees; about the middle of their box, a corner or edge of it, or a point, all as one or each on its own, as one step; a locked object stays |
| `remove_objects` | objects, or groups with all their objects, as one step |
| `align_objects` | lines objects up on an edge or a middle, or spaces them evenly, or by an exact `gap`; a group moves as one, one alone lines up on the artboard |
| `repeat_objects` | copies objects in a grid with a gap, or around a circle; a group is copied as a group of its own |
| `nest_objects` | packs objects onto the artboard by their shapes with a gap and a margin from its edges (3 mm unless given), clear of what lies there already, helpers and reserved areas included; L and T shapes lock into each other and small parts go into the holes that the laser cuts out of large ones; with `turn` a part turns by the degree, else only half round, which keeps the grain; parts of one outline also go in rows, all turned alike, which often fits more; of the layouts that leave out the fewest parts on the fewest plates it keeps the one with the largest free rectangle, and the same parts give the same layout; a group named by its id or name moves as one, a single group named by its objects nests its parts, and the panels of a box nest each apart and stay in their group; with `plate`, by its number or name, it nests onto that plate and leaves the plates before it as they are; what doesn't fit goes onto further plates beside the artboard, unless `plates` is false: each plate takes as much of the parts by area as it can, from all still to lay, whichever plate they lay on, so the large parts fill the first plates and the small ones fill the gaps of the next, and plates at the end that the nesting emptied go; it runs beside the app, which stays responsive and shows each way that it tries, and Escape ends it without a step; returns where each part went (plate, x, y, degrees) and the largest free rectangle of the last plate |
| `list_plates` | the plates of the drawing, sheets of the size of the artboard in rows of three, each with its name where it has one, the top left corner where it lies on the canvas, its objects and how long the laser runs it; and the plate that the window shows (`shown`) |
| `show_plate` | a plate by its number or its name, shown as the user's click on it in the bar of the plates shows it: the window glides to it and marks it, the phone too, and the photo of the bed moves under it as one step; the agent shows the plate that it works on, so that the user watches it there, and the tools that name no plate take it. A plate that the drawing doesn't take is refused with those that it does, and so is a name that two plates share; the drafts of variants are no plates |
| `add_plate` | an empty plate after the last one, not while the drawing has variants |
| `remove_plate` | an empty plate; the plates after it move one place to the left with what lies on them |
| `set_laser_modules` | the module of the X1 that cuts, that scores and that engraves, as a setting for every project: `55@co2`, `20@blue` (the diode), `30@red` (fiber), `5@uv` or `60@red` (MOPA); the drawing takes it at once, each layer of those processes with its material's values for the module where Promptline knows them, and `kept` names the layers that keep theirs; without a module, the modules as they are |
| `name_plate` | a plate gets a name besides its number, such as its material or whom it is for, shown as *Plate 2 · Oak* in the bar of the plates, over the plate, on the phone and in the names of the files for xTool Studio; an empty name takes it away |
| `open_in_xtool` | the drawing in xTool Studio, as the menu File opens it, from a file beside the project, which is saved first where it has none: a drawing of several plates one plate at a time, the one that the window shows unless another is named, which the window then shows; with `ids`, only those objects of one plate, such as one part of a job, in a file named after the first. The same design opened again opens its file again, as xTool Studio or the user left it, never a copy each time; nothing while a holder that the photo of the bed found, such as a clamp, is not kept free, or while a part lies on an area kept free or nearer to it than the gap |
| `save_xtool_files` | a file for xTool Studio for each plate that holds something, in a folder that the user chooses |
| `make_assembly_guide` | an assembly guide of the design as a PDF, which the chat offers to download and to open ([assembly guides](#assembly-guides)); it refuses 3D pictures of a model whose check says that it lacks parts that the laser cuts, or the back of a part, until the agent placed them or left out with why what doesn't belong in the finished piece; a guide it refuses names every reason at once, each 3D picture to take anew among them |
| `edit_assembly_guide` | changes a guide of the chat without making it anew: its title and other texts, its cover, and its steps one change after another, a step's words, parts, pictures, tip or caution, a step moved, added or removed; by the rules of `make_assembly_guide`, as a new version ([assembly guides](#assembly-guides)) |
| `list_parts` | the parts that the laser cuts out, plate by plate: each with its plate and the plate's name, its box, its area, its holes with their boxes and, once placed, their middles in the world, and where `place_parts` put it ([3D in SolidCraft](#3d-in-solidcraft)) |
| `place_parts` | places parts in the world as they go together: where the corner of each lies, which way its laser side faces, its turn, the plate that holds its back where one does, and with `on` the part that it is glued on, which it moves with; with `leave_out`, parts that don't belong to the build, each with why |
| `set_joints` | the hinges and slides of placed parts, by name: the part that moves, the part it moves on, its axis and how far it may move; a joint that can't move, 0 to 0, is refused, as a part that holds fast is glued with `on` of `place_parts` |
| `build_in_solidcraft` | the design in 3D in SolidCraft, part by part, the material as thick as it is, the engravings as pictures on the faces; then the check against the plates and of each joint |
| `show_3d` | a picture or a GIF of the model in the chat, in the window and on the phone: from a corner or a side, with joints posed or moving, once round the model, apart, or the parts one after another; as fast as the user wants; for a step of a guide aimed at its new parts, see-through where walls hide them, and outlined; no view of a design whose last build lacks a part or the back of one, and a view whose build finds that says so, as the guide would refuse it |
| `offer_3d_view` | the model in the chat to turn in Promptline itself, in the window and on the phone, without SolidCraft: each part as thick as the material with its marks on its faces, apart by a slider, each joint by a slider of its own; answers what the user sees ([3D in Promptline](#3d-in-promptline)) |
| `read_from_solidcraft` | what the user changed in SolidCraft, against the plates: parts changed, gone and new; with `apply`, the changes in the plates in one step |
| `count_fits` | how many more copies of a part, or of a group, fit onto the free material by their shapes, beside what lies there: the zone of the material found on the bed, else the artboard less its margin; at most 200, and with `place` placed there as one step; the window shows each copy as it is laid |
| `make_series` | a series of a design, such as a name plate for each name of a list or each order of a table or a CSV of the chat: where its texts say `{Name}` or another column, each copy says the values of its line, a group of its own, nested on the artboard; with `onPieces`, each goes onto a piece of its own that the camera of the X1 found on the bed instead, in the order that a reader goes, in its middle, turned with it and smaller where it must be, and the lines that found no piece are named |
| `personalize_design` | the same design once for each name of a list, such as a bauble per name, where the name is a text of the design: the template (a group) takes the first name, a copy each other, each a group named after its name; the name takes the place of the words of its text in their font and their middle, as large as they were or smaller, never beyond their width (`fit` box, or a `width` of its own), into a closed shape of the design (`fit` shape), or at their size (`fit` none); a text on a curve or an arc stays on it; `rows`, `columns` or a CSV `file` of the chat fill several texts; the copies come one after the other on the canvas, then nested onto the plates (in rows with `nest` false, onto the first plate with `plates` false, onto the pieces found on the bed with `onPieces`), all of it one step; with `preview`, nothing changes, and it names the names that shrink a lot and those with characters that the font lacks |
| `fit_text_in_shape` | a text as large as the outlines of its letters fit into a closed shape, such as a heart, a coaster or a plate, at a margin from its edge (2 mm unless given) and in its middle; with `lines`, its words may break into up to 3 even, centred lines where that makes them larger; one step |
| `add_stencil_bridges` | bridges for the islands in the letters of texts and paths, such as the middle of an O, an A or an 8, as a stencil needs them: one for each island, the shortest that holds it, away from where it runs thin, about an eighth of the height of the capitals wide unless given; a text becomes a path of its letters; one step |
| `weld_letters` | the letters of a text or a path welded into one piece, as a name to cut out: united where they touch, joined to their neighbour by a connector just above their line where they don't, the dot of an i to its stem, and along a bar where asked; returns how many pieces are left, 1 where all hold together |
| `import_svg` | the drawings of SVG files sent with a message of the chat, each a group named after its file; with `own_size` each at the size that its file gives, such as the parts of a box drawn to measure, in rows from a point; else all of one size, the longer side of what each draws by its outline, or its `width`, its `height` or the `diameter` of its round part, such as the outer diameter of a bauble without its hanger; returns the box of each; with fill, the largest size at which nesting fits them all onto the material, nested there, while the window shows each size that it tries; else in rows from a point |
| `read_svg` | what an SVG file sent with a message of the chat holds, to build on it, change or improve it: its size in mm, the box of what it draws, its elements, the colours of its shapes, its groups and layers, its texts, what `import_svg` leaves out, and all of its markup in parts of 40,000 characters, as the Read tool of Claude Code cuts long lines of path data |
| `import_pdf` | a PDF or an Illustrator file (`.ai`) sent with a message of the chat, as vectors true to size: on a layer for each colour, or all of it on the `layer` given, its pictures where they lie; the first page on the plate shown, each further one on a plate of its own, or only the `pages` given; with `own_size`, the default, at the size of the file, else by its longer side (`size`), its `width` or its `height`, at `x`, `y` on the plate; returns for each page its plate, scale and box, the layers with their colours, the number of paths and pictures, the text without outlines with its place and size, what it changed, the paths beyond a clip and the pages that stayed out |
| `import_xs` | a project of xTool Studio (`.xs`) or of xTool Creative Space (`.xcs`) sent with a message of the chat, its objects where xTool Studio draws them, on a layer for each process with the power, speed and passes of the project; into an empty document with the working area of its machine, else as layers on top; names what it left out |
| `personalize_picture` | a design made anew for other names from a picture or objects: a picture job for each name, the first alone as a sample, the rest with `all` |
| `move_objects` | objects onto a layer by its id or its name, above its other objects |
| `group_objects`, `ungroup` | a group of objects under a name, each on its layer still, which the canvas selects as one, and a group taken apart |
| `add_finger_box` | the panels of a box with finger joints to cut, from its sizes, the thickness, the finger, the kerf, with or without a lid |
| `add_puzzle` | a jigsaw puzzle to cut over an area or a picture: pieces across and down, knob size, seed and frame; with `id`, changes one |
| `update_box` | changes the numbers of such a box, whose panels it draws again |
| `add_folding` | a folding box with a tuck at each end, a greeting card folded once, or an envelope for a card: its outline to cut, its folds to score |
| `update_folding` | changes the numbers of such a box, card or envelope, whose outline and folds it draws again where they are |
| `add_cake_topper` | a cake topper to cut: a name in a font, its capitals as high as given (30 mm unless given), welded into one piece on one stake or two, with their length, width and point, and a bar under the letters unless not; a group that keeps its numbers, with one path |
| `update_cake_topper` | changes the numbers of such a topper, the name and the font included, whose path it draws again |
| `combine_shapes` | shapes united, subtracted, intersected or excluded into one path; holes stay holes, also in a union, and many shapes combine in pairs, which is fast |
| `outline_stroke` | turns the strokes of shapes into the filled areas that they cover |
| `join_paths` | paths whose ends meet joined into one, and closed where an end meets its start, such as the lines of a DXF drawing |
| `normalize_paths` | paths made clean for the laser in one step: each part turned so that its holes stay open as by the rule of even and odd, open parts whose ends meet joined, and lines that lie on others taken away, an outline drawn twice or the stretch of a line along another; of the named paths or groups, else of all that are shown; with `check`, only what it would do; returns how many lines still lie on others right after it, 0 when it is done |
| `smooth_path` | paths made smooth for the laser in one step, named by ids, names or groups: the steps of pixels and jagged lines become curves, true arcs and circles within a `tolerance` in mm, while corners stay corners; a part that would stray farther, or is smaller than four tolerances, stays as it is, so that no pattern is lost; without a tolerance, three quarters of the steps of pixels it finds, at most 1 mm, else 0.1 mm; returns the points and the steps of stairs before and after |
| `constrain_side` | a point pinned, also on another object; kept on, at a distance from or symmetric to another point; curves kept tangent; or a side kept as a direction, a length or another side says. Returns the degrees of freedom left |
| `unconstrain_side` | the constraints of a kind, or all, taken off a side of a path, its points staying |
| `follow_side` | an object kept on a point of a side of a path, at a distance and, if asked, an angle to it, following the path; or let go |
| `centre_on` | an object kept with its centre on the centre of another, at a distance, as that one moves or changes size; or let go |
| `text_along` | a text run along another path, rectangle or ellipse, which it follows as that one changes; where, how far above it, flipped; or let go |
| `text_radius_from` | a text bent where it stands by the radius of a circle, ellipse or curved path, which it follows; plus a distance, up or down; or kept |
| `spread_along_side` | an object that follows a side, and copies of it, spread evenly along the side, each following it |
| `break_apart` | a path or a text of several parts (subpaths, as a compound path has them) broken into one path for each, holes staying with their part, or each hole a path of its own too with `holes` |
| `fill_holes` | the holes of paths and texts filled, such as the inside of an outlined star, the opening of a ring or the counter of an O: all of them, the one around each point of `at`, or those smaller than an area in mm² (`below`); a text becomes a path; where none is filled, says why, with the size of the smallest hole |
| `remove_subpaths` | parts of paths and texts removed: the one at each point of `at`, and the closed ones smaller than an area in mm² (`below`), such as the specks of a traced picture; what lies inside a part goes with it, and a path of which nothing is left goes |
| `round_corners` | the sharp corners of paths rounded by a radius in mm, as arcs |
| `add_contour` | the contour at a distance around shapes, outside or inside, such as the cut line of a sticker; around a picture, it follows what the picture shows |
| `make_stamp` | a rubber stamp of a design: its fills and strokes mirrored and raised, the rest inside a frame at a margin (3 mm unless given) engraved away on the top layer that engraves, the frame cut on the top layer that cuts with a notch in the middle of its top edge for the handle, as a group in place of the design; the drawing takes the rubber of the library, which gets Stamp rubber where it has none |
| `add_weeding` | weeds vinyl: a frame at a margin (3 mm unless given) and lines across, down or both between its parts, stopping the margin before each part, on its cut layer |
| `engrave_picture` | a picture prepared for raster engraving, in grey, in dots, in the round dots of a halftone or at a threshold, at the lines per mm of its machine, with brightness, contrast, gamma and sharpen, which stay on the picture: a new mode keeps them, `reset` takes them back to neutral; `none` puts it back; answers with the raster it has now |
| `compare_engraving` | a picture engraved in each raster method side by side, as small PNG previews in the colours of the drawing's material: grey, Floyd–Steinberg, Jarvis, Stucki, Atkinson, threshold, halftone and ordered, or the `modes` given, at its lines per mm and with its adjustments; `view` `whole` or `detail` (its middle at the real dots), `size` 64 to 512 pixels; the window shows them in its sheet Compare, where the user picks one; changes nothing |
| `crop_picture` | a picture cut to a part of it, in its mm, in its place |
| `vectorize_picture` | a picture made into a drawing for the laser, its dark shapes as filled curves or the middle lines of its strokes, prepared by the picture model first where asked; at a `width`, a `height` or the `diameter` of its round part where given, in the same step; a `warning` where steps of the pixels of the picture are left |
| `remove_background` | the plain background of a picture made clear here on the computer, at once and without the picture model: the colour that most of its edge shares, white, near-uniform or any other, within a `tolerance`, from the edges inwards, so that the inside of a letter stays, the line between them partly clear; `upscale` makes it up to four times larger first; a photo whose edge shows no one colour has none |
| `make_depth_map` | a depth map of a picture for relief engraving: a picture in grey of how near each point is, near white and far black (`invert` the other way), as large as the picture and right above it, engraved in grey and selected, one step; the picture stays, no longer engraved. `method` `local`, the default, estimates it here on the computer with Depth Anything V2 Small, which downloads once (27 MB) at the first depth map; `picture-model` has the picture model draw it in the background as a job of pictures, only where the user asks for it ("über Claude", "über Codex") or is unhappy with the local one. Named a depth map, it makes it again from its picture, in its place |
| `trace_picture` | a picture traced into a drawing of its dark shapes, filled paths with their holes, right above it, or in up to 16 colours, a filled path of each; a picture of few pixels at its own pixels made up to four times larger, a circle as a true one, and a `warning` where steps of its pixels are left |
| `make_layered_picture` | a picture made into 2 to 6 plywood sheets to stack, by brightness or its tones, each cut in one frame with its number |
| `make_inlay` | shapes made into an inlay: each a pocket cut out of the base plate, half the base's kerf inside, and an insert of a second material, half its kerf outside, less a `fit` from tight to loose (±0.3 mm); the kerfs from the library unless given, the export not making up for them again; shapes with tips too sharp for a pocket's corner (deeper than 0.05 mm) rounded by the radius of the beam unless `round` is false; with two shapes or more an engraved number beside each pocket and on its insert; pockets on a layer Base plate, inserts on a layer Insert on a new plate after the last, nested there live unless `nest` is false, Escape keeping the inlay unnested; one step; returns the groups, the plate, the kerfs, the sharp corners and the nesting |
| `show_pictures` | pictures of the chat by their paths, at most 384 pixels on their longer side, as images for the agent: new ones, the one the user chose, ones the user sent, such as a sketch drawn in the chat |
| `live_view` | the live video of a camera of the X1, `far` the overview camera or `near` the close one, on or off under the drawing in the window, for the user to watch; how it stands: live, starting, paused for a photo, shown elsewhere such as in Home Assistant or xTool Studio, or not available. With `phone`, the open pages of the paired phones show it too, in their Live tab, where it plays on in picture-in-picture over the home screen; the answer says how many phones have their page open. The agent sees no picture of it; `capture_bed` takes one |
| `capture_detail_photo` | a sharp photo of an area of the X1's bed, joined from photos of the close camera as the head moves, once the user allows it |
| `capture_bed`, `fetch_c1_scan`, `fetch_o1_scan`, `read_bed` | the X1's bed photo, the C1's last mat scan or xTool Studio's last scan of the O1's board under the drawing in mm, the artboard that board, with the material, its likely preset and the height that the red dot measures, as xTool Studio shows it; the bed the document holds. Every piece of material by itself, two coasters as two and never the frame of the bed, and every holder on the X1's photo, such as a clamp, a weight or a magnet, each numbered from 1 in the order that a reader goes, with its box, area and outline; `read_bed` says of each holder whether an area kept free covers it, and under which plate the photo lies, its places in mm on the canvas. A new photo lies under the plate that the window shows; one of the overview camera also measures the height with the red dot, at the middle of the design on that plate where it lies on the material, else at the middle of the largest piece, after the user's yes in a window of Promptline, unless `measure` is false |
| `outline_pieces` | the outline of pieces of material that the photo of the bed found as paths, one each with its holes, by their numbers or every one, as one step, on a layer by its id or its name |
| `place_on_material` | the design, or objects, groups or layers named, laid onto the material that the photo of the bed found, as *Place on Material* of the sheet of the devices does, as one step: in the middle of a piece by its number in `read_bed`, else the largest, at its own size, turned as the piece lies or a quarter more where it then lies wholly on it, else upright; says whether it fits, the piece with its box and angle, and the box of the design. Objects that a click can't select are refused, and so is a bed without material. `read_bed` gives each piece the angle it lies at |
| `set_bed_photo` | the photo or the scan of the bed and the material found on it shown or hidden, as the two toggles of the status bar do, which the settings keep and which change no export and no job; the photo kept in the project or not, or laid under another plate, as one step; with `remove` alone, the photo or the scan taken out with its zone, pieces and holders, as one step that undo takes back, the heights kept. It refuses a toggle with nothing to show, and `remove` with anything else or with nothing to remove; `read_bed` says whether each shows |
| `measure_height` | the height of the material at 1 to 9 points of the X1's bed by the red dot, once the user allows it in a window of Promptline: each point, their mean and spread; the overview photo then lies at the mean. With `forget`, the heights measured are forgotten as one step, as the button of the sheet of the devices does |
| `list_materials`, `set_material` | the user's library of materials, Promptline's as the user edited them and the user's own, each with its thickness, kerf, the presets of each process, how many example photos it has and its label as every material picker of the window shows it, such as *Slate · 5 mm*; the material of the drawing and the preset of each layer; the drawing set to a material and its standard values, as one step, as a choice in the layers panel or the sheet *xTool devices* does, the material alone where no layer has a process that it has values for |
| `add_material`, `update_material`, `remove_material`, `restore_materials` | a material of the user's own added, from another's values if asked; a material's name, thickness, kerf or standard values changed; one deleted, or hidden where it is Promptline's; Promptline's brought back as they came. The library holds for every project |
| `make_material_test` | a material test as one step: a cell of each power with each speed, around the standard values of the material to engrave, score or cut, each on a layer of its own with its values, labelled in the user's language; the group and each cell with its id and values, for `save_preset` |
| `make_kerf_test` | a kerf test as one step: a comb whose slots are narrower than a tab by twice the kerf that each number says, cut with the material's values and no kerf; the narrowest slot that holds the tab tells the kerf, which `update_material` keeps |
| `save_preset`, `apply_preset`, `rename_preset` | the power, speed and passes of a layer, or of the cell of a material test for the material that it tests, kept as a named preset of its process, such as Dark; layers set to a preset, or to the standard values, as one step; a preset renamed or deleted |
| `add_material_sample` | an example photo of a material, from the photo of the bed (a rectangle, else the zone of the material, else all of it) or from a picture file sent with a message, which the recognition of the bed compares with from then on; with `remove`, the one of that number deleted, the oldest first |
| `set_material_zone` | where the material lies, which nesting fills: rectangles less a margin, outlines in mm on the canvas, on one plate, which the zone and the photo then lie under, or, with scan, what of a sheet on the scan of the C1 is still free; with `find`, the material, its pieces and its holders found again on the photo under the drawing |
| `cut_scan` | cuts out print on paper: the last scan of the C1, or the one under the drawing, with a cut line around each printed shape at a margin |
| `add_sticker_sheet` | a sheet full of copies of a sticker at a gap, cut out one by one with a peel tab, a peel border or none, or kiss cut on it |
| `add_peel_tabs` | closed shapes cut through with a round peel tab and a kiss cut across its base, or kiss cut with a border cut through around them |
| `set_parameter` | a named parameter, a number or a formula of others; every field whose formula names it follows in the same step |
| `add_layer`, `update_layer`, `move_layer` | a layer with its process, or with `from` a copy of a layer with its objects, as Duplicate Layer; its name, process, visibility, lock, kerf for the export of SVG and DXF, the kiss or die cut of the C1, or a module of the X1 of its own; what the laser does, with the lines per cm, the dots per inch, the dot duration and the beam of the galvo where the module engraves by them; its place |
| `remove_layer` | a layer removed: an empty one simply, one with objects with them deleted or moved onto another layer, the one below unless named, each keeping its process; a document keeps one layer. A layer that an agent made, such as that of a picture which was vectorized, goes by itself with the step that empties it; a layer of the user stays |
| `set_artboard` | the size of the artboard, or the working area of a machine that the export and the check then go by |
| `set_cup` | the artboard round a cup on the O1's rotary attachment: its diameters at the top and the bottom, its handle and the length of the print, and how much narrower a tapered cup prints at its narrow end |
| `list_machines` | the machines of xTool and the user's own, with their working areas, finest details, lines per mm and processes, and the one that the artboard names |
| `save_machine` | the artboard kept as a machine of the user's own, as the button of the inspector of the artboard does, with a name, its finest detail and its lines per mm; the own machine that the artboard names changed, or deleted with `remove`; more than 20 are refused |
| `save_project` | the project saved as File > Save does, in its file; where it has none, or with `as`, the user chooses the file in the dialog |
| `undo`, `redo` | the newest step of the history, whoever made it |
| `get_view` | how the window shows the drawing now, as [below](#the-window-and-the-agent): the objects selected there, the plate shown, the zoom and the part of the canvas in sight, and the switches of the status bar |
| `set_view` | the view changed as the buttons of the title bar and the status bar change it, for the user to watch: one zoom, or the box of objects, or a region in mm; the grid, its spacing, snapping, the outline view and the material preview. Objects on a hidden layer and the zoom to an empty selection are refused |
| `select_objects` | objects selected in the window as the user's clicks select them, so that the user sees which ones the agent means: by ids, added, all, alike in colour or process, or none. What a click can't select, on a hidden or a locked layer or locked itself, is refused |
| `checkpoint` | the document as it is now kept under a name, a safe point before a risky change; not a step, a checkpoint of the same name replaced; kept with the open document while Promptline runs, not in the project file, the last 30 |
| `restore_checkpoint` | the document of a checkpoint brought back as one step, which undo takes back, instead of a long row of undo; says which checkpoints there are where the name is unknown |
| `list_checkpoints` | the checkpoints of the open document: name, when kept, how many steps were done then, how many objects |
| `run_tools` | many calls of the other tools in one call, in order, such as twenty texts, ten moves and an align: one round of the model instead of one each, one step of the history under its label that one undo takes back, each change shown on the canvas as it happens; where a call fails, the changes before it are taken back and the error names the call and why, except a call that only looks, such as a preview that the busy window draws late, which the answer names as failed while the run goes on; a layer of the agent's emptied on the way stays until the end, and goes then if it is still empty; a layer is named by its id or its name; returns the answer of each call, a long one cut short, as [below](#several-tools-in-one-call) |

The tools name an object by its id or by its name: names are aliases, which no two objects or groups share. A tool that takes a list of ids also takes a group by its id or its name, such as the `group-1` that `import_svg` returns, which stands for all its objects, and a layer by its id or its name for all of its objects. A tool that takes one object takes a group of one object too. Where a name is unknown, the error lists the groups, layers and objects of the document, at most 30, so that the next call finds the right one. `combine_shapes`, `add_contour`, `add_icon`, `make_stamp`, `engrave_picture`, `compare_engraving`, `trace_picture`, `make_layered_picture` and `make_inlay` need the window, whose CanvasKit computes the geometry; it has a minute for one step, as many detailed shapes take it some seconds. Where nothing would change, the error says why: shapes that don't overlap, an open line without an area, a picture or a text without an outline, or a contour inside that leaves nothing of shapes thinner than twice its distance, with their size.

A call that the document refuses answers with an error that says what is wrong and what it takes, so that the agent can correct it.

A tool that adds or moves objects answers with their box, x, y, width and height in mm, so that the agent places the next object without measuring first: `add_shape`, `add_text`, `add_icon`, `combine_shapes`, `add_contour`, `outline_stroke`, `group_objects`, `align_objects`, `repeat_objects`, `update_object` and `transform_objects`.

### Several tools in one call

Each round of the model makes the user wait, many seconds each, far longer than the tools themselves. `run_tools` takes a list of calls, each a tool by its name with its arguments as it takes them alone, and a label, such as "Namen eintragen", and runs them in order in one call:

- **One step.** All its changes are one step of the history under its label, which one undo takes back. A step that the user makes meanwhile stays a step of its own between them.
- **Live.** The window draws each change as it happens, with a short pause after it, so that the user sees the changes come one by one.
- **All or nothing.** Where a call fails, the calls after it don't run, and the changes before it are taken back, so that the drawing is as it was. The error names the call and why it failed, with the answers of the calls before it. A call that names no tool, has wrong arguments or can't run inside `run_tools` stops it before any call runs.
- **Answers.** It returns the answer of each call in order. An answer over 3,000 characters is cut short: its lists to their first 10 items, its long texts, and else its JSON; the tool called alone answers in full. The pictures of `render_preview` and the like follow the answer.
- **What it takes.** The tools that read, `render_preview`, the geometry of the window (`combine_shapes`, `add_contour` and the like) and the nestings (`nest_objects`, `import_svg` with fill, `count_fits` with place) run inside it, each in turn; a nesting shows its tries as it searches, and Escape ends it and with it the whole call.
- **What it doesn't take.** `run_tools` itself; `undo`, `redo`, `checkpoint` and `restore_checkpoint`, as `run_tools` is one step itself; what waits for the picture model, the user or a machine: `generate_pictures`, `wait_for_pictures`, `personalize_picture`, `sticker_from_picture`, `vectorize_picture` with `prepare` or `saveSvg`, `make_depth_map` with `method` `picture-model`, `open_in_xtool`, `save_xtool_files`, `capture_bed`, `capture_detail_photo`, `measure_height`, `align_camera`, `fetch_c1_scan` and `cut_scan` unless `fetch` is false, `build_in_solidcraft`, `show_3d` and `read_from_solidcraft`, `save_project`, `export_svg` with `save` and `export_file`, which offers the user a file; and what changes the user's library of materials or templates, which a call that fails couldn't take back: `add_material`, `update_material`, `remove_material`, `restore_materials`, `save_preset`, `rename_preset`, `add_material_sample`, `save_template` and `save_machine`.

The arguments of a call can't use the answer of a call before it, such as the id of a new shape: a call that needs one goes into the next round. Names help here, as a call can name an object that a call before it named, such as `add_text` with `name` and then `update_object` with that name. The chat shows the call as one row with its label, and the agent's instructions ask it to put the changes that don't need each other's answers into one `run_tools`.

### The window and the agent

The agent can do what the user does in the window, and the user watches it there.

- **The view.** `get_view` reads what the window shows: the selection, the plate, the zoom, the part of the canvas in sight and the switches of the status bar. `set_view` and `select_objects` change them through the same functions as the buttons and the clicks of the user, so that the canvas follows at once. They change nothing of the drawing and make no step of the history.
- **Rules as refusals.** What the window can't do, the tools refuse with a message that says why and what to do instead: selecting an object on a hidden or a locked layer, copying onto a locked layer, moving a locked object in the stack, showing objects on a hidden layer.
- **A test that keeps it so.** `test/agent-parity.test.ts` reads every action of the window from what the window is built of: the command registry, the menus, the shortcuts, the controls and sheets of the page, the fields and buttons of the inspector and the buttons of the sheet of the devices. `src/main/mcp/parity.ts` names the tools of each, or one of a few reasons why the agent needs none, such as a dialog of the system that only the user's hand answers. A new button without either turns the test red. [Decision 0447](decisions/0447-every-action-of-the-window-has-a-tool-of-the-agent-or-a-reason.md) says why.

### The check

`check_document` holds the design to the artboard and to the machine that the artboard names, an xTool X1, O1 or C1 or one of the user's own, as `list_machines` lists them.

- **Errors:** objects beyond the artboard, or beyond the working area of the machine; processes that the machine doesn't offer, such as print and cut on the X1.
- **Warnings:** open paths to cut; shapes that lie on each other or share a line, which the machine would follow twice; parts to cut whose outlines cross; details or gaps narrower than the kerf of their layer, else the finest detail of the machine, else 0.1 mm; parts under 0.5 mm; text that stays out of the export.
- **Notes:** layers without a process, and hidden layers.

It looks at the parts of all layers at once, a part being a group or an object of no group: parts on each other, of any layers, are a warning, as are parts to cut nearer than the least gap of 1 mm, unless one lies in the other; anything on, in, around or nearer than the gap to an area kept free (`reserve_area`) is an error. Each finding has its places, each with the ids of its objects, the point in mm where they meet and a key, such as `too-close:gear-a+gear-b`.

A finding that a file or a template brought is marked as such (`source`), and the check after a turn never gives it to the agent. `acknowledge_findings` leaves a finding as it is, until it changes. `check_document` takes another least gap with `gap`, and lists the findings left as they are with `accepted`. `update_object` with `reserved` makes an object an area kept free, and a helper as well; `reserved: false` or `helper: false` ends it. [The check and the chat](check-and-chat.md) says how the user works with them.

### Previews

`render_preview` draws a picture for the agent, 768 pixels on its longer side unless `pixels` asks for 128 to 1600:

- **Where:** the artboard; some objects or groups alone (`ids`); with `zoom`, only their box with a small margin, at the full size of the picture; or a region in mm (`region`), such as 30 mm around a place of the check, at up to 2540 dpi, so that a gap of 1 mm shows as a gap.
- **How** (`mode`): as the window draws it (`drawing`); as the hairlines of the outlines in the colour of their process, without fills, so that holes and the openings of letters show as the laser follows them (`outline`: cut red, score blue, engrave black, a picture grey, no process light grey); over the photo of the bed, which `capture_bed` takes (`material`); or as it looks burnt into its material (`as-lasered`).
- **Time:** the window has half a minute for a picture, as one over a large photo of the bed takes it seconds and pictures asked at once wait for each other. Where it is still busy, such as with a 3D view, the error tells the agent to ask again itself in a moment, one picture at a time, and never to ask the user to free the window.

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

The chat on the right sends each message to the `claude` that you installed and signed in to, with your own subscription, as [decision 0004](decisions/0004-the-agents-are-the-command-line-tools-of-the-user.md) decides. Promptline starts it once for the chat and gives it each message as a line of its input, so that only the first message waits for Claude Code to start ([one process for the chat](#one-process-for-the-chat)):

- in print mode with a stream of JSON, whose steps the chat shows as they come: each call of a tool as soon as it starts, and the answer word by word (`--include-partial-messages`);
- with its thoughts as summaries (`--thinking-display summarized`), which the chat shows as they grow and then folds away under their heading; a Claude Code that doesn't know the option ends at once, and Promptline starts it again without it;
- with the MCP server of Promptline as its only tools (`--strict-mcp-config`), under a token that the app makes at each start and that no other client knows;
- in a folder of its own under the data of the app, so that it reads no `CLAUDE.md` of a project;
- with the message on stdin, never on the command line;
- with `--resume` where a new process takes over the chat, so that one chat is one session of Claude Code;
- without the tools and skills of Claude Code itself (`--tools`, `--disable-slash-commands`), only Read where files go with the message, which makes each request about a tenth as long;
- with the tools of Promptline at once (`ENABLE_TOOL_SEARCH=false`), not behind a search for them that would cost a round of the model at every message;
- at the pace that the list under the chat chooses: **Fast**, **Balanced** or **Thorough**, which `--effort` passes on as low, medium or high, and Codex as its `model_reasoning_effort`.

### Files with a message

The paperclip, a drop or a paste adds files to the next message: pictures, PDFs, Illustrator files, text, SVG, DXF and projects of xTool Studio, at most 50, each at most 20 MB and all of them at most 200 MB together, such as every part of a box, an SVG each. Those that can't go stay out, and one line of the chat names them with why.

The agent reads an SVG file with `read_svg`, which shows all of it, where the Read tool cuts long lines of path data: it can build on a design, change it or improve it, not only place it. It places the drawing with `import_svg`, with `own_size` to keep the size of the file, rather than writing its paths out again, and changes the shapes there with the tools, such as `join_paths`, `smooth_path`, `normalize_paths` and `update_object`.

A PDF or an Illustrator file, such as a template bought to cut, the agent places with `import_pdf`, as vectors true to size on a layer for each colour, rather than drawing it again or placing a picture of it, and tells you of the text that came without outlines. `import_svg`, `read_svg` and `add_picture` send a PDF there.

### Assembly guides

Asked for assembly instructions, the agent makes them with `make_assembly_guide` as a PDF on A4, in the user's language:

- **a cover** with the title, a picture (one of the chat, such as a generated photo of the finished piece, else the whole design), how long it takes, how hard it is, and how many parts and steps;
- **what you need:** the tools and material as a list to tick off, and the parts, each with a letter, its outline, its count and its size in mm;
- **the steps,** numbered, each one plain action with the parts that it takes by their letters and outlines, one or more pictures of the chat side by side, which every step has, one at least of its own (the tool refuses a step without one, and a step that shows only pictures of other steps), and a tip or a caution;
- **a last word,** such as how to care for the piece, and the page numbers at the foot of each page.

Without parts named, each group of the design is a part, else each object on a layer that is cut. A hidden window that runs no script prints the page as the PDF. The chat then shows the file on a card: **Download** saves it where the user chooses, and **Open** opens it in the program of the system. Pictures of the chat download the same way, from the slideshow and from a picture chosen. [Decision 0360](decisions/0360-assembly-guides-and-downloads-in-the-chat.md) says why.

Beside the PDF Promptline keeps what the guide is made of: its texts, its parts and steps, and its pictures, each named by what it shows. The phone shows the guide from it step by step ([Promptline on the phone](phone.md)), and a guide changes without being made anew:

- **By hand.** **Edit** on the card of the guide opens a sheet with the title, the cover picture, and each step's words, tip, caution and pictures. The pictures come from those of the chat: a click on one swaps it, **+** adds one, **×** removes it. A step moves by a drag of its handle, or by the arrow keys on it; **Add a Step** and the bin add and delete one.
- **By the agent.** `edit_assembly_guide` changes the title or another field, and the steps one change after another: a step's words, parts, pictures, tip or caution, or a step moved, added or removed. So the user asks the chat for *make step 3 clearer* or *swap steps 4 and 5*, and the rest stays as it was.

Both keep the rules of `make_assembly_guide`: every step has words, at least one picture of its own that no other step shows, and only parts of the guide. The editor refuses to save otherwise and says which steps and why, and the sheet stays open. **Save** makes the PDF again as a new version with its date. It goes by its title, so the same title folds it over the older versions, and a new title starts a group of its own. The files of a guide lie in the temporary folder, as its PDF does. A chat that comes back, as after a start of Promptline, has its guides to edit and to show step by step while that folder is there.

### 3D in SolidCraft

Promptline builds the plates of a design as the piece that they make, in SolidCraft, a free CAD app (MIT or Apache-2.0) that the user installs beside it; Promptline starts it where it doesn't run. The chat agrees with the user how the parts go together and which move, then:

- **Placing.** `list_parts` lists the parts that the laser cuts out, and `place_parts` places each where it goes: the face that the laser works on faces outward or inward as the plate's name says, such as "Deckel innen", and a plate that holds a part turned over gives the engravings of its back.
- **Building.** `build_in_solidcraft` builds each part in SolidCraft's window as the user watches, its outline exactly as the laser cuts it, as thick as the material, each engraving, score and print as a picture on its face. It saves the model beside the project as a file `.sc`.
- **The check.** After each build Promptline compares the model with the plates: each part that the laser cuts in the model, unless its plate or its own name says a test, a sample, a spare or a jig, or `place_parts` left it out with why; no hidden layer with objects on the plates, as a hidden layer stays out of the model as out of the laser's job; each part there, as large and where it was placed; each picture on its face, not turned or stretched; no engraving that lies on no part, or else the part whose back the name of its plate says, with where that back lies; the engraved side facing out or in as the plate's name says, and as the other parts do; texts and pictures on the walls upright; the fingers in their slots, no part below the floor or touching none; no two parts running into each other. The agent mends each problem before it shows the model, and *Build in SolidCraft (3D)* of the menu shows them.
- **Joints.** `set_joints` gives hinges and slides; the build makes them and turns each from its closed to its open end, so that a lid that runs into a wall on its way shows as a problem. A part placed `on` another, such as a hook glued on a lid or a knob on a latch, is fixed to it and moves with it, in the sweeps and in the views.
- **Views.** `show_3d` shows the model in the chat, as a JPEG or a GIF, in the window and on the phone: assembled, with a lid opened as far as it goes, a lock opening and then the lid, once round the model, apart, or the parts coming one after another. `seconds` sets the pace; the user says *slower*, and the agent shows it again. The pictures are of SolidCraft's window in its presentation mode, so the engravings show as in the window; a click opens one large. Builds, views and readings back take the window one after another, in the order asked, so views asked for all at once, as the steps of a guide, each show their own parts, pose and camera. They show the model of the last build, in its own tab, even where an earlier build of the file that the user changed stays open. A build or a view refuses while layers that the agent hid itself stay hidden: the agent hid the layers of the engraved pictures for clearer views, and the user got pictures without them. A layer that the user hid stays the user's, out of the laser's job and the model. Only where the user asks in so many words for views without the engravings does the agent give `show_3d` those words in `bare`; Promptline finds them in the user's messages of the chat, else refuses, and the view leaves the engravings out of its picture alone, while the design stays as it is. They also wait until each part that moves has a joint that moves it all the way: the check finds a part that sits in a round hole of another without glue, which turns, and one in a slot with room to spare, which slides, and asks for a hinge along the axis of the hole, all round for a round part such as a wheel or a hub, or a slide along the slot as far as it goes.
- **Tempo.** Under each animation, in the window and on the phone, a slider sets how fast it plays, from ¼× to 4×, at once and without asking the agent, and a button pauses it. Large, it plays at the same tempo, with its own slider. The tempo stays while the chat is open; where the system asks for less motion, an animation waits for Play.
- **The way back.** `read_from_solidcraft` reads the model as the user changed it in SolidCraft: a part whose outline changed, such as by a new hole, one that is gone, and a new body. With `apply` it takes them into the plates in one step, which undo takes back: the new outline in place of the old, the engravings as they are, a new part on a new plate.
- **Assembly guides.** `show_3d` with `parts` shows the parts of the first steps, and with `focus` the parts that a step adds, as a guide to assembling furniture shows them. The camera aims at them by itself: from the corner where they show best, measured from the boxes of the bodies in SolidCraft, ray by ray from each face of the new parts toward the camera; close to them with what lies round them; and where walls hide them, such as a lock inside the closed box, it looks through those walls, which show see-through, their pictures hidden. A blue outline marks the new parts, their outer edge only. `make_assembly_guide` takes each still as a picture of its step.

[Decision 0384](decisions/0384-promptline-builds-the-plates-in-3d-in-solidcraft.md) says why.

### 3D in Promptline

The model also turns in Promptline itself, without SolidCraft: in the window and on the phone, live with the design.

- **Opening it.** Once the agent placed or built the parts, `offer_3d_view` puts the model in the chat, with **Turn in 3D**. Each view of `show_3d` has the same button under it, and **Turn the Model in 3D** of the menu opens it at any time.
- **What it shows.** Each part that the laser cuts, where `place_parts` placed it, or flat as on its plates while none is placed: its outline with its holes, as thick as the material, and what is engraved, scored or printed on its faces as the plates show it, on its laser side and, where `place_parts` gave one, on its back. The walls are dark, as the laser burns them. A note says where the parts lie flat, or where the material doesn't say how thick it is.
- **Turning it.** A drag turns the model, the wheel zooms, a right drag moves it; on the phone one finger turns it, two fingers zoom and move it. **Apart** takes the parts apart from the middle, each joint of `set_joints` has a slider that moves its part with the parts glued on it, and **Reset View** brings the view back.
- **Live.** While it stays open, it follows the design as it changes.
- **Light.** three.js (MIT) draws it with WebGL, only while something moves. The window and the phone load it only when the view opens, some 180 kB packed on the phone. A row of five boxes, 30 parts, turns at 60 frames a second on the phone's page, also with its CPU four times as slow, in 3 to 5 ms a frame. A system without WebGL, such as a server without a graphics card, gets a note that says so.
- **What the agent hears.** `offer_3d_view` answers what the user sees: how many parts, assembled or flat, the size, the thickness, each face with marks and which way it faces, and the joints with how far each moves and the parts that it moves.

[Decision 0449](decisions/0449-promptline-turns-the-model-in-3d-itself-with-three-js.md) says why.

### Taking an answer back

Under each answer of the agent that changed the drawing, a row says how many steps it made, such as *Steps of the agent: 3*, with two buttons:

- **Before**, held down, shows the drawing as it was before the answer, and lets go of it after.
- **Undo This Answer's Changes** takes back all the steps of the answer in one step, which the canvas follows at once. The row then says *Changes taken back*, and **Bring Them Back** brings them back as one step. Undo and redo take that step like any other.

The row stays under every answer whose steps the history still holds, also under older ones. Steps that came after an answer, by you or by a later answer, can't stay without it: Promptline asks first, *Undo the later changes too?*, and **Undo All** takes the answer and everything after it back in one step, which **Bring Them Back** brings back as a whole. In a project opened again, the row only says how many steps the answer made, as the history starts anew with the file. The phone shows the same row ([Promptline on the phone](phone.md)).

### Searching the chat and its pictures

A long chat opens fast, also one of thousands of entries with hundreds of pictures: the window draws its newest part first and the older parts as you scroll up, while the message you read stays where it is. The search and **Pictures and PDFs** cover the whole chat all the same, and a place or a picture further back draws its part of the chat and shows there.

Over a chat with messages, a field searches it, as **Ctrl+F** (**Cmd+F** on macOS) does from anywhere in the window, a field included. The words are found as typed, without regard to case, in the messages, the answers, the thoughts shown and the titles of the slideshows, not on their buttons. Each place is marked, the one shown now stronger, from the newest, and the field says which of how many it is: *3 of 7*. **Enter** and the arrow up go to the one before, **Shift+Enter** and the arrow down to the one after, round at the ends, as do the two arrows beside the field. **Escape** empties the field. Where the chat changes, as the agent answers, the search goes on in the chat as it is now.

Read further up than a few lines, an arrow down shows over the end of the chat; a click on it goes back to the newest message, and the arrow goes. The chat of the phone has the same arrow.

**Pictures and PDFs** beside the field shows everything that the chat made in a sheet, the newest first: the pictures as tiles, the PDFs and other files as rows with their size and when they were made. The card of a file in the chat and on the phone says when it was made, too, and the phone has the same sheet ([Promptline on the phone](phone.md)).

- **Versions:** the PDFs of one name, as an assembly guide that the chat made again, show as one row, the newest; **2 older versions** under it unfolds the others, each with its date, to open or to download.
- **A picture large:** a click on a picture shows it large, whole as its file is, with the arrows and the arrow keys to the others, **Download**, **Show in Chat**, which closes the sheet and shows the picture in its slideshow, marked for a moment, and **Draw on It**, which opens the pad of a sketch over the picture ([A sketch for the chat](#a-sketch-for-the-chat)). **All** and **Escape** go back to all of them.
- **Files:** a click on a PDF opens it in the program of the system, and each tile and row downloads from its own button.

### One process for the chat

Claude Code runs as `claude -p --input-format stream-json --output-format stream-json` and waits for the next message after each answer. A new process takes over, with `--resume` and the session of the chat, where a message needs what only a start sets: another pace, the tool Read for files that go with it, another command or another session, such as the chat of another tab. Another model needs no new process: Promptline asks for it with a `set_model` request of the protocol of Claude Code, and starts a new process only where that isn't answered within ten seconds. The stop button ends the process with all that it started; the next message starts a new one. A process that ended between two messages hands the message on to a new one.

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

If `claude` is missing or not signed in, the chat says so and how to fix it. Codex follows once it can be tested.

## Pictures from a prompt

The list under the chat chooses who makes new pictures:

- **ChatGPT** through Codex, with the plan of the user;
- **OpenAI API** with a key of your own, which you save in the settings under **Pictures**;
- **No pictures**.

The key goes into the keychain of the system through Electron's safeStorage: the Keychain on macOS, DPAPI on Windows, the secret service on Linux. The file `provider-keys.json` in the data of the app holds only what the keychain sealed, and the page never gets the key back. Where the system has no keychain, the settings keep no key.

`generate_pictures` makes the pictures in the background: it answers at once with a job, so that the turn ends and the chat goes on while the pictures take their minute or two. The chat shows a row with a turning ring and the time that the job runs, then the pictures as a slideshow, or why there are none. The agent waits for a job with `wait_for_pictures` where it needs the pictures in the same turn, at most five minutes. Given `place`, a light grey placeholder holds the place on the drawing until the first picture takes it, as wide as the placeholder and in its own proportions; where the job makes none, the placeholder goes again. A placeholder that the user deleted or replaced meanwhile is left as it is. [Decision 0240](decisions/0240-pictures-are-made-in-the-background.md) says why.

The slideshow asks the user to choose: *4 drafts – choose one* over the large picture, numbered thumbnails, the arrow keys and the digits to go through them, and **Use This One**. A click on it sends the choice at once, as a message of the user such as *Take draft 2.* with the picture as its chip, and the agent hears which picture it was, its number and its file, and goes on with it: it places it, or puts it in place of the placeholder or of the picture that the first one took, then vectorizes or engraves it as planned, without asking again. The slideshow folds to the picture chosen, and **Show All** brings the others back. *Place on the Canvas*, *Keep in the Chat* and **Download** stay beside it, quieter, for the picture alone; a picture chosen downloads from the button on its corner. The phone shows the same choice: a tap on a picture shows it whole, with **Use This One** under it.

The agent sees new pictures without opening their files, which lie in the folder of Codex, outside its own: `wait_for_pictures` answers with the pictures themselves, at most 384 pixels on their longer side, after their paths, and `show_pictures` shows any picture of the chat by its path, such as the one chosen. The instructions of the server give the pictures a paragraph of their own: of several, the agent never chooses one itself unless the user tells it to, says that they come in the chat, and ends its turn; a choice comes as the next message, which it goes on with.

**Motifs of others,** such as a character of a game or a film, a logo or a brand, are the user's decision: what is fine for private use, the user knows. The agent says so once, in one sentence, then draws, traces or generates the motif as asked.

The picture model may still refuse it by its own rules, as OpenAI's often does for such characters, with a *safety rejection*. Promptline can't switch that off, and the agent doesn't disguise the motif to get past it. The chat line of the job then says so and names what works without a picture model: a picture of the motif that the user sends, which **Vectorize for the Laser** traces into lines.

Each picture placed from the chat keeps its prompt, its provider and its model in the document. The inspector shows them when the picture is selected, and the project file keeps them.
