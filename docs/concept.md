---
description: "What Promptline is and how it is built: an AI-first vector editor for the X1, the O1 and the C1 of xTool, on Windows, macOS and Linux, whose chat with Claude Code or Codex draws on the canvas, and which hands its designs to xTool Studio."
---

# The concept of Promptline

Promptline is a vector editor whose centre is a chat. You tell it what to draw or change, and an AI agent draws it on the canvas, where you can keep working by hand. It is made for graphics that leave the screen: logos, icons, illustrations and layouts that a laser engraves or cuts, a printer prints or a cutter plots.

This page is the plan that the [decisions](decisions/README.md) and the milestones of the issues follow. It changes when a decision changes.

## Who it is for

First for its maintainer, who makes things with three machines of xTool:

| Machine | What it does | What Promptline gives it |
| --- | --- | --- |
| X1 | a modular laser: CO₂, with diode, UV, fiber and MOPA modules | paths to cut and score, areas to engrave, photos to engrave as rasters |
| O1 Omni Printer | prints in colour and white with UV ink, on its small or large board and round cups | artwork in colour at its size in mm, on the board or unrolled round the cup |
| C1 Color Cutter | prints, scans and cuts, 304.8 mm wide | artwork with a contour to cut around it, such as stickers |

Promptline complements [xTool Studio](https://www.xtool.com/pages/xtool-studio-software-download), the successor of xTool Creative Space, as [decision 0031](decisions/0031-promptline-complements-xtool-studio.md) decides: Promptline designs and prepares, and Studio keeps the machine, the material with its power and speed, the camera and the job.

| Promptline | xTool Studio |
| --- | --- |
| designing with the AI and by hand, tracing, generating images | driving the machine, its camera and the alignment on the material |
| the process of each layer: cut, score, engrave, print and cut | power, speed and passes of each material |
| the fabrication check: kerf, open paths, the working area | the preview, the focus and the start of a job |
| the handover: SVG or DXF in mm, text as paths, a colour for each process | the import, the material, the job |

## What it does

### The chat

- A large chat panel on the right of the canvas, always visible; the tools on the left, the layers and properties in panels that fold away.
- Each chat runs **Claude Code** or **Codex**, chosen per chat with its model, through the command-line tool that you installed and signed in to with your own plan, and needs no key of an AI service. A key of OpenAI for pictures or of fal.ai for models of 3D, where the user saves one in the settings, stays sealed by the keychain of the system ([Pictures from a prompt](mcp.md#pictures-from-a-prompt)).
- The agent draws and changes the document through the tools of Promptline: it creates and edits shapes, paths, text and layers, sets the operation of a layer, traces an image, generates one, checks the design for the machine and exports it.
- **Here first:** a short, clear request about one picture, such as *stell das frei*, *als Strichzeichnung*, *Tiefenkarte*, *lies den Text* or *vectorize it*, and *mach daraus ein 3D-Modell* in a crystal, runs here at once with the tool that the agent would call, without the agent and its quota: the picture that the message names, else the one it points to, else the only picture of the drawing. Anything longer or unclear goes to the agent, as does a request whose tool fails here, with why; the agent reads at its next message what ran here.
- It sees the canvas when it asks to: the tool `render_preview` gives it a picture of the canvas or of a part of it.
- **A sketch by hand:** *Sketch* beside the paperclip opens a pad over the canvas, faint, over a picture of the chat, or on blank paper, with a pen, lines, rectangles, ellipses, texts, dimensions with their values and an eraser; over the pad the pointer is a dot of the colour and width of the pen, or a ring as large as the eraser. The sketch goes with the message, and the agent reads it as a rough sketch: it draws cleanly what it means, where it lies in mm, rather than tracing it ([A sketch for the chat](mcp.md#a-sketch-for-the-chat)).
- **Live or proposed:** by default the agent changes the canvas live, and every change can be undone like one by hand. In the proposal mode it shows the change before and after, and you take it or leave it.
- **Variants side by side:** asked for variants, the agent lays two or three drafts side by side, A on the artboard and B and C each on a sheet like it to its right, and the view shows them all. A button above each, *Take Variant B*, keeps that one on the artboard and removes the others, in one step that undo takes back; "take B" in the chat does the same. Until then the export, the check and the price go by A alone.
- The chats are saved in the project file, so the agent knows the history of a design when you open it again.

### Working by hand

Selection, moving, scaling and rotating with exact values, the pen tool for paths, rectangles, ellipses, polygons and stars, text, boolean operations, offsets, alignment, layers and groups, guides and snapping, undo and redo of every step.

The tools that draw show a crosshair of their own, dark with a white halo, which stays visible on the white artboard and on the photo of the bed. The text tool writes as in xTool Studio: a click places a text, the words go where you type, and Escape, Enter or a click elsewhere keeps them; an emptied text goes again. Text and words are one step for undo. A double click on a text, or the text tool on it, gives its words to type over. Space held over the canvas moves the view with a drag, whatever tool is chosen, as the middle button and the hand do.

The library of the "+" holds the icons of Lucide, free under the ISC licence: a word in English or German, such as *Herz*, finds them, and a click puts one into the drawing as the area that its lines cover, a filled outline to cut or engrave.

It holds codes as well: *QR Code …* and *Barcode …* open a small sheet with a preview of the code as it engraves. A QR code says a text or a web address, a Wi-Fi network that a phone joins, or a contact card; a DataMatrix says a text, Code 128 a text of plain letters and digits, and EAN-13 the 12 or 13 digits of an article, with its digits beneath. Each comes as one filled path whose dark modules are merged into few closed outlines, so that the laser leaves no seam between them, in a size in mm with its quiet zone, and inverted for slate or anodised aluminium, which the laser makes lighter. The code stays editable: a double click, or *Edit Code …* in the inspector, opens its sheet again; the chat adds and changes codes with `add_code`.

It holds your own templates too, for every project: *My Templates* keeps the selection, or the whole drawing, under a name with a small picture. A text that says `{Name}` and a parameter that is a number, such as the width of a sign, become its fields. A click on a template shows them, and Enter puts it in with what you typed, as a group named after it, in one step. The pencil renames a template and the bin deletes it; the chat takes one as well, as in "Take my template Door sign with the name Probe".

### Parametric design

Everything is parametric, as in a program of CAD and as [decision 0040](decisions/0040-everything-is-parametric.md) decides; [Parametric design](parametric.md) shows how it works today:

- **Parameters** of the document, such as `thickness = 3 mm` or `width = 120 mm`, with a unit and a description.
- **Formulas** in every field of a number, such as `=width/2 - kerf`; an object keeps them, and follows every change of a parameter.
- **Parametric shapes** keep what they come from: the sides of a polygon, the points of a star, the sizes, the thickness and the kerf of a box with finger joints.
- **Constraints** between shapes, such as coincident, parallel, equal, tangent or a distance, which a solver keeps true, with a tree of the features that records what each object comes from.
- **The agents** set parameters and write formulas and constraints instead of numbers, so that "make it for 4 mm plywood" changes one parameter.

### Fabrication

- The document measures in **millimetres**, and its artboard can be the working area of a machine.
- Each layer, or each object, has an **operation**: *cut*, *score*, *engrave* (vector or raster) or *print and cut*. Power, speed and passes belong to the material in xTool Studio.
- **Device profiles** for the X1, the O1 Omni Printer on its two boards and its rotary attachment, and the C1 Color Cutter come with the app: their working areas and the operations that they offer. You add your own.
- **The handover to xTool Studio:** SVG in mm with every text as paths and a colour for each operation, DXF and PNG, each as Studio imports it without a step by hand, and Studio's project format, `.xs`, which *Open in xTool Studio* writes.
- **And back:** a project of xTool Studio (`.xs`), or one of the older xTool Creative Space (`.xcs`), opens in Promptline, by *Open*, by *Import*, dropped onto the window, given to Promptline by the system, such as with *Open with*, or sent in the chat (`import_xs`). Its paths, lines, rectangles, circles, pictures and the outlines of its texts come in where Studio draws them, with a layer for each process and the power, speed and passes of its profiles, for the C1 the kiss or the die cut and the tool with its values, its groups and the working area of its machine. Each canvas of the project, a tab of Studio, comes onto a plate of its own, in the order of the tabs and with the name that the canvas has, a canvas on the other board of the O1 on a plate of that machine; an empty canvas takes no plate. Imported into a drawing, its first canvas comes onto the first plate and each further one onto a new plate after the last. A component of Studio, such as a puzzle that it made, comes in as a group of its parts, each where the component puts it, in the colour of its layer and with its settings where a part has none of its own. What Promptline doesn't read, it names, such as a text without outlines, inks of the O1 other than colour on white, a component whose parts the file doesn't hold, and the models, the pictures and the texts of a canvas in 3D (`MODEL_3D`, `BITMAP_3D`, `TEXT_3D` and the other types that end in `_3D`), which a drawing in the plane can't hold. A project of xTool Creative Space comes in as xTool Studio takes it over when it opens one: the values of each object as its material or its own values give them, the colours of its layers and its groups. The long paths that xTool Studio keeps apart from their objects, in its folder `vectors`, come in too.
- **PDF and Illustrator files** come in as vectors, true to size: by *Import*, dropped onto the canvas, pasted, or sent in the chat, which places them with `import_pdf`. An Illustrator file (`.ai`) comes in by the PDF inside it, which Illustrator saves with *Create PDF Compatible File*, as it does unless that is turned off.
  - Lines, curves and rectangles come in mm as the PDF measures them, 1 pt being 25.4/72 mm, on a layer for each colour of their line, else of their fill, named by the colour where a page has more than one. Pictures come along where they lie, on a layer for raster engraving.
  - A clip counts: a path that it hides stays out, and one that reaches beyond it comes in whole, which Promptline says.
  - A text comes in as outlines where the PDF holds its font. A text in a font that the PDF only names, such as Helvetica, has no outlines to take: it stays out, and Promptline names it, so that you set it again as a text of your own.
  - The first page lands on the plate shown, each further page on a plate of its own, up to 50 plates. What a hidden layer of the PDF holds stays out.
  - What Promptline changes it says in one message: dashed lines come in solid, patterns black, and gradients, vertical text and pictures over 40 megapixels stay out.
- **Drawings from other programs:** an SVG filled by the rule of even and odd, in an attribute, a style or the rule of a class, keeps its holes open. Promptline turns each part inside an odd number of others against its outline, so that the canvas, the SVG and the project of xTool Studio, which fill by the winding, leave the holes open, and every inner outline stays a line to cut; a project of xTool Studio filled by even and odd comes in the same way. On a layer that cuts or scores, a drawing comes in as lines without a fill. *Clean Up Paths* in the context menu of paths, or `normalize_paths` in the chat, does the same for paths that are there already, joins open parts whose ends meet, and takes away lines that lie on others of the same process, so that the laser runs along each line once, while a cut stays beside an engraving of the same shape, and an engraved area goes only for another that is the same; right after it, it checks that none is left. A locked path stays as it is.

### AI features for making things

| Feature | What you ask | What happens |
| --- | --- | --- |
| Sticker contour | "Make stickers of these" | a cut contour at a distance around each motif, for the C1 |
| Rubber stamp | "Make a stamp of this" | *As Stamp …* in the context menu: the design mirrored, raised in a frame at a margin whose rest is engraved away, the frame cut with a notch for the top of the handle, on Stamp rubber, in one step (`make_stamp`) |
| Fabrication check | "Is this ready for the laser?" | open paths, double lines, details finer than the kerf, overlaps, objects outside the working area |
| Boxes and joints | "A box 10 × 8 × 5 cm of 3 mm poplar" | the parts with finger joints, compensated for the kerf |
| Nesting | "Fit these on one sheet" | the parts arranged on the material with the least waste |
| Inlays | "Inlay this star in walnut" | each shape a pocket in the base plate and an insert of the second material, the kerf of each made up for in its outline and a fit from tight to loose; corners too sharp for the beam rounded by its radius; small engraved numbers pair them; the inserts nested live onto a plate of their own, all as one step (`make_inlay`) |

### Images

- **Tracing:** a photo or a sketch becomes clean paths, in black and white or in colour. A picture of few pixels is traced at its own pixels made up to four times larger, so that its edges run between them: a circle comes out as a true circle, and curves and arcs come without the steps of the pixels. Where steps are left, the chat hears of them.
- **Backgrounds:** *Remove Background* in the inspector or the context menu of a picture, or `remove_background` in the chat, makes its background clear here on the computer, without the picture model: a plain one at once, white, near-uniform or any colour that its edge shares, from the edges inwards, so that the inside of a letter stays, with a soft line between them; the subject of any other, as of a photo, cut out by [ISNet](https://github.com/xuebinqin/DIS) in a worker of the window, its edge soft, in a second on the graphics card. ISNet downloads once, 179 MB, at its first use, never before. The same ISNet frees the subject of a photo for `sticker_from_picture` and makes the silhouette that *Vectorize* traces, so that none of them needs the picture model or its quota. A picture of few pixels can be made up to four times larger first.
- **One object of several:** *Cut Out the Object Here* in the context menu of a selected picture, or `cut_out_object` in the chat with a point in mm, keeps only the object under the pointer, such as one cup of a table or one person of a group, and makes the rest clear, here on the computer by [SAM](https://github.com/facebookresearch/segment-anything), as the smaller [SlimSAM](https://github.com/czg1225/SlimSAM), free under the Apache License 2.0: 40 MB, downloaded once at the first object, a few seconds on the graphics card. The chat can ask for the whole object, a part of it or a detail.
- **One model after the other:** what one of them made, the next takes as it is. A picture whose background is clear already, as SAM, ISNet or a PNG left it, keeps it: *Remove Background* changes nothing, the silhouette of *Vectorize* comes from its own clear pixels, and TripoSR, the line drawing, the sticker and the papercraft start from it, without cutting it out again.
- **Text in pictures:** *Recognize Text* in the context menu of a picture, or `read_text` in the chat, reads the text of a photo of a sign, a scanned label or a sketch with words here on the computer by [Tesseract](https://github.com/tesseract-ocr/tesseract) in the build of [Tesseract.js](https://github.com/naptha/tesseract.js), free under the Apache License 2.0, in German and English, line by line with how sure it is: in a few seconds on the processor, without the picture model or an upload. The menu, and the chat where asked, writes each line that it is sure of as a text in its place, its letters as large as fill the line, right above the picture, so that a sign can be engraved again in clean letters; the picture stays to check them against. The language data download once, 4 MB, at the first text read, never before. *Lies den Text* in the chat shows the text read, without the agent.
- **Line drawings:** `draw_as_lines` in the chat, or *As a line drawing* in the sheet of *Vectorize*, draws a picture again as clean black lines on white here on the computer, by the contour style of [Informative Drawings](https://github.com/carolineec/informative-drawings) in a worker of the window: 17 MB, downloaded once at the first line drawing, a moment on the graphics card or some seconds on the processor. *Vectorize* traces the lines in the same step, so that a photo becomes a drawing for the laser without the picture model.
- **Depth maps:** *Make Depth Map* in the inspector or the context menu of a picture, or `make_depth_map` in the chat, makes a depth map for relief engraving: a picture in grey of how near each point is, near white and far black, right above the picture and as large, which it covers on the canvas, engraved in grey, so that the laser burns the far parts deepest; the picture stays, no longer engraved. [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small), free under the Apache License 2.0, estimates it here on the computer in a few seconds, in a worker of the window. Promptline downloads the model once, 27 MB, when the first depth map is made, never before, and keeps it only where its SHA-256 is the one it expects; the bar above the canvas shows how far the download came. Where the result isn't good enough, *Remake with Picture Model* in the bar, the inspector or the context menu has the picture model of the chat draw it instead, in its place, and *Remake on This Computer* goes back.
- **Smoothing:** *Smooth Paths* in the context menu of paths, or `smooth_path` in the chat, makes the steps of pixels and jagged lines smooth curves, true arcs and circles within a tolerance in mm. Corners stay corners, and a part that would stray farther than the tolerance, a small one, and teeth or battlements stay as they are, so that no pattern is lost.
- **Generating:** the tool `generate_pictures` makes pictures from a prompt, which the agent can trace next: by the image generation of Codex through the ChatGPT plan of the user, by the OpenAI API or Nano Banana of Google with a key of the user's own, or through OpenRouter with a sign-in of the user's own, whose pictures show what they cost and stay within a budget of the month ([Pictures from a prompt](mcp.md#pictures-from-a-prompt)). Claude has no image model of its own, so a chat with Claude uses the same tool.
- **Layered pictures:** a picture becomes 2 to 6 sheets of plywood to cut and stack, by even steps of brightness or by its own tones. The lowest is a full plate, each higher one has more of the dark cut away, and all share one frame with the number of the sheet engraved in a corner. The sheet shows them stacked in the colours of the material before it makes them; the chat uses `make_layered_picture`.
- **Raster engraving:** a photo prepared for the laser, in greyscale and dithered, with Floyd–Steinberg, Jarvis–Judice–Ninke, Stucki and others, or as a halftone of round dots. Its brightness, contrast, gamma and sharpen follow sliders live and stay on the picture, and Compare shows every method side by side as it engraves on the material before the user picks one.

### Other agents

Promptline runs an **MCP server** while it is open. Claude Desktop, Cursor or Claude Code in a terminal connect to it and use the same tools as the chat inside the app. A new client asks once, and you allow it in the app; it gets a token of its own then, and every change that it makes shows in the undo history.

## How it looks

Professional, calm and technical, like an editor of the Mac with the precision of a program of CAD, and the same on Windows, macOS and Linux, as [decision 0028](decisions/0028-the-window-follows-apples-human-interface-guidelines.md) decides after Apple's Human Interface Guidelines:

- The canvas is a technical drawing: a grid in mm that follows the zoom, on the artboard and on every plate and variant beside it, rulers in mm that count from the corner of the artboard, a status bar with the position of the pointer, the zoom, the grid and its snapping, and the toggles of the photo or scan of the bed and of the material found on it.
- The zoom is fine and exact. A notch of the wheel with Ctrl or ⌘ zooms 10 % about the pointer, however many pixels the system makes of a notch, and a pinch of the trackpad follows the fingers smoothly. The buttons and Ctrl with + or − step through the levels 10, 25, 50, 75, 100, 150, 200, 300, 400 and 800 %, and on past them twice or half as near. The zoom of the status bar is a field: a click chooses its percent, digits and one decimal mark, a comma or a point, replace it and Enter takes them, and Escape puts the zoom back; its arrow opens a list with fitting the artboard, fitting the selection where something is selected, and the levels, and the arrow keys step a level. The agent sets the same percent with `set_view`.
- The canvas stays smooth with thousands of paths. A zoom or a pan shows the picture of the last drawing, scaled and moved, and draws it sharp again once the view rests; the turns of the wheel within one frame draw once; a change of the selection alone shows that picture as it was; a drag draws only the objects it moves, over the picture of the others. The picture is never what the machine gets: the drawing anew, which the canvas shows at rest, is the one that the test compares with the SVG.
- The canvas fills the window. The toolbar, the tools and the sidebar float above it, of a translucent material that lets the drawing show through, and each can hide.
- Light and dark appearances, the accent colour of the system, and its settings of contrast, transparency and motion.
- The icons of Lucide, the same on every system, and the font of the interface of each system.

## How it is built

| Part | Choice | Why |
| --- | --- | --- |
| Desktop app | Electron, for Windows, macOS and Linux from one code base | the same Chromium on every system, and Node for the agents and the MCP server |
| Document | a model of its own in TypeScript, in mm, with layers, operations and device profiles | what the AI changes is a model that it can read and describe, not pixels |
| Changes | every change is an operation, by hand or by the AI, and the window gets only what a step changed | undo, redo and the proposal mode for free, each in a time that grows with the step, not with the drawing |
| Drawing | CanvasKit, Skia in WebAssembly, on WebGL | fast with many objects, and the path operations of Skia |
| Geometry | Skia's path operations, Clipper2 for offsets | booleans and kerf compensation |
| Text | opentype.js | text to paths, which the laser and the cutter need |
| PDF | pdf.js of Mozilla, under the Apache License 2.0, in the main process | the paths, colours, text outlines and pictures of a PDF or an Illustrator file, true to size |
| Tracing | Potrace in black and white, VTracer in colour | clean paths from images |
| Agents | the command-line tools of Claude Code and Codex, as processes of their own | the plans of the user, and no AI library inside the app |
| Tools for agents | one MCP server of the app | the same tools for the chat and for other clients |
| Project file | a zip with the document as JSON, its images and its chats | one file that keeps a design and its history |
| Loading | the window's code in chunks: the sheets used rarely, opentype.js and the solver of constraints load when first needed | the window starts with a quarter less to read |
| Long work | a thread of its own beside the main process, for packing a project, its copy after a crash and the checks of a large design | the window keeps answering while a project of many MB is packed, and Windows never calls it frozen |

A test compares the drawing of CanvasKit with the exported SVG, pixel by pixel, so that what you see is what the machine gets.

## Quality

- The core, the document, the operations, the geometry, the export, the MCP server and the agent bridge, is tested with every line, branch and function covered.
- The window is tested end to end with Playwright in Electron, and by the comparison of pixels.
- An end-to-end test opens two large projects with pictures and long chats, switches between their tabs and saves one, and fails where a tab takes long to show or the main process stops answering.
- Another adds 1500 paths in one step, undoes and redoes it and goes to another tab and back, and fails where a step takes long or the tab doesn't show its drawing at once.
- Every pull request builds the installers on Windows, macOS and Linux and starts the installed app, and every release carries them, attested, from which the installed app updates itself.
- The interface speaks English and German.

## Milestones

The first release, 0.1, holds the first five milestones, built in this order:

1. **Core and chat:** the document in mm, the canvas, the tools by hand, the chat with Claude Code and Codex, the MCP server with its first tools, the project file.
2. **Parametric design:** parameters, formulas in every field and parametric shapes, which the box with finger joints builds on.
3. **Fabrication export:** operations and device profiles, the handover of SVG, DXF and PNG to xTool Studio, the fabrication check.
4. **Tracing and images:** tracing in black and white and in colour, `generate_image` with Codex.
5. **Raster engraving:** greyscale and dithering for photos.

After that, the constraints with their solver and the tree of the features, and the AI features for making things: sticker contours, boxes with finger joints and nesting. Each milestone is an issue with its parts.
