---
description: "What Promptline is and how it is built: an AI-first vector editor for the X1, the O1 and the C1 of xTool, on Windows, macOS and Linux, whose chat with Claude Code or Codex draws on the canvas, and which hands its designs to xTool Studio."
---

# The concept of Promptline

Promptline is a vector editor whose centre is a chat. You tell it what to draw or change, and an AI agent draws it on the canvas, where you can keep working by hand. It is made for graphics that leave the screen: logos, icons, illustrations and layouts that a laser engraves or cuts, a printer prints or a cutter plots.

This page says who it is for, what it does and how it is built. The [decisions](decisions/README.md) say why, and the [roadmap](roadmap.md) what each version brought.

## Who it is for

First for its maintainer, who makes things with three machines of xTool:

| Machine | What it does | What Promptline gives it |
| --- | --- | --- |
| X1 | a modular laser: CO₂, with diode, UV, fiber and MOPA modules | paths to cut and score, areas to engrave, photos to engrave as rasters |
| O1 Omni Printer | prints in colour and white with UV ink, on its small or large board and round cups | artwork in colour at its size in mm, on the board or unrolled round the cup |
| C1 Color Cutter | prints, scans and cuts, 304.8 mm wide | artwork with a contour to cut around it, such as stickers |

Promptline complements [xTool Studio](https://www.xtool.com/pages/xtool-studio-software-download), the successor of xTool Creative Space, as [decision 0031](decisions/0031-promptline-complements-xtool-studio.md) decides: Promptline designs, prepares and hands over, and Studio keeps the machine and the job.

| Promptline | xTool Studio |
| --- | --- |
| designing with the AI and by hand, tracing, pictures, the model in 3D | driving the machine, its camera and the alignment on the material |
| the process of each layer, with the power, speed and passes of its material | the fine-tuning of these values for the job |
| the check for the machine: kerf, open paths, the working area | the preview, the focus and the start of a job |
| the handover: a project of xTool Studio for each plate, or SVG and DXF in mm | the import, the material, the job |

## What it does

### The chat

- The chat has the first place in the sidebar on the right of the canvas, beside the layers, the inspector, the history and the features; the tools are on the left.
- Each chat runs **Claude Code** or **Codex**, chosen per chat with its model, through the command-line tool that you installed and signed in to with your own plan, and needs no key of an AI service. A key of OpenAI for pictures or of fal.ai for models of 3D, where the user saves one in the settings, stays sealed by the keychain of the system ([Pictures](pictures.md#keys-and-sign-in)).
- The agent draws and changes the document through the tools of Promptline: it creates and edits shapes, paths, text and layers, sets the operation of a layer, traces an image, generates one, checks the design for the machine and exports it.
- **Here first:** a short, clear request about one picture, such as *stell das frei*, *als Strichzeichnung*, *Tiefenkarte*, *lies den Text* or *mach daraus einen Vektor zum Schneiden, 290 mm breit*, *mach daraus ein 3D-Modell* in a crystal, *in xTool Studio öffnen*, *mach ein Produktbild*, *make a preview to approve*, and *spiegeln* or *ich brauche es spiegelverkehrt*, which turns over what is selected or else all that shows on the plate, runs here at once with the tool that the agent would call, without the agent and its quota: the picture that comes with the message, which is laid onto the drawing first, else the one that it names, else the one it points to, else the only picture of the drawing. Anything longer or unclear goes to the agent, as does a request whose tool fails here, with why; the agent reads at its next message what ran here.
- It sees the canvas when it asks to: the tool `render_preview` gives it a picture of the canvas or of a part of it.
- **A sketch by hand:** *Sketch* beside the paperclip opens a pad over the canvas, faint, over a picture of the chat, or on blank paper, with a pen, lines, rectangles, ellipses, texts, dimensions with their values and an eraser; over the pad the pointer is a dot of the colour and width of the pen, or a ring as large as the eraser. The sketch goes with the message, and the agent reads it as a rough sketch: it draws cleanly what it means, where it lies in mm, rather than tracing it ([A sketch for the chat](mcp.md#a-sketch-for-the-chat)).
- **Live, and yours to take back:** the agent changes the canvas while you watch, and every change can be undone like one by hand. Under each answer that changed the drawing, *Before* shows it as it was, and *Undo This Answer's Changes* takes all its steps back at once.
- **Variants side by side:** asked for variants, the agent lays two or three drafts side by side, A on the artboard and B and C each on a sheet like it to its right, and the view shows them all. A button above each, *Take Variant B*, keeps that one on the artboard and removes the others, in one step that undo takes back; "take B" in the chat does the same. Until then the export, the check and the price go by A alone.
- The chats are saved in the project file, so the agent knows the history of a design when you open it again.

### Working by hand

Selection, moving, scaling and turning with exact values, the pen for paths, rectangles, ellipses, polygons and stars, text, boolean operations, offsets, alignment, layers and groups, guides and snapping, undo and redo of every step: [Working by hand](editor.md) shows it all, with every shortcut.

- **The pointer** of the tools that draw is a crosshair of their own, dark with a white halo, which stays visible on the white artboard and on the photo of the bed.
- **The library** of the + holds parts, codes, tests, the icons of Lucide and your own templates.

### Parametric design

Everything is parametric, as in a program of CAD and as [decision 0040](decisions/0040-everything-is-parametric.md) decides; [Parametric design](parametric.md) shows how it works today:

- **Parameters** of the document, such as `thickness = 3 mm` or `width = 120 mm`, with a unit and a description.
- **Formulas** in every field of a number, such as `=width/2 - kerf`; an object keeps them, and follows every change of a parameter.
- **Parametric shapes** keep what they come from: the sides of a polygon, the points of a star, the sizes, the thickness and the kerf of a box with finger joints.
- **Constraints** between shapes, such as coincident, parallel, equal, tangent or a distance, which a solver keeps true, with a tree of the features that records what each object comes from.
- **The agents** set parameters and write formulas and constraints instead of numbers, so that "make it for 4 mm plywood" changes one parameter.

### Fabrication

- The document measures in **millimetres**, and its artboard can be the working area of a machine.
- Each layer, or each object, has an **operation**: *cut*, *score*, *engrave* (vector or raster) or *print and cut*. Power, speed and passes come from the material of the drawing, for each layer, and xTool Studio takes them over.
- **Device profiles** for the X1, the O1 Omni Printer on its two boards and its rotary attachment, and the C1 Color Cutter come with the app, the X1 also round a cup and inside a crystal: their working areas and the operations that they offer. A working area of your own is kept with *Save as my machine* in the inspector of the artboard.
- **The handover to xTool Studio:** *Open in xTool Studio* writes a project of Studio (`.xs`) for a plate, with the process and the values of each layer, and opens it there. SVG in mm with every text as paths and a colour for each operation, DXF and PNG are there for other programs.
- **And back:** a project of xTool Studio (`.xs`), or one of the older xTool Creative Space (`.xcs`), opens in Promptline: by *Open*, by *Import*, dropped onto the window, given to Promptline by the system, or sent in the chat (`import_xs`).
  - **What comes in:** its paths, lines, rectangles, circles, pictures and the outlines of its texts where Studio draws them, with a layer for each process and the power, speed and passes of its profiles, for the C1 the kiss or the die cut and the tool with its values, its groups and the working area of its machine. The long paths that Studio keeps apart from their objects, in its folder `vectors`, come in too.
  - **What is hidden in Studio,** alone or with its layer, comes onto a hidden layer, so that it stays out of the next job until you show it. A picture that Studio engraves in greys or dot by dot keeps that.
  - **Several canvases:** each canvas of the project, a tab of Studio, comes onto a plate of its own, in the order of the tabs and with its name; an empty one takes no plate. Imported into a drawing, the first canvas comes onto the first plate and each further one onto a new plate after the last.
  - **Components,** such as a puzzle that Studio made, come in as a group of their parts, in the colour of the layer and with its settings where a part has none of its own.
  - **What stays out** is named: a text without outlines, inks of the O1 other than colour on white, what Studio changes in the greys of a picture (`BITMAP INVERTED`, `BITMAP ADJUSTED`), a component whose parts the file doesn't hold, and the models, pictures and texts of a canvas in 3D, which a drawing in the plane can't hold.
  - **A project of Creative Space** comes in as xTool Studio takes it over when it opens one: the values of each object as its material or its own values give them, the colours of its layers and its groups.
- **PDF and Illustrator files** come in as vectors, true to size: by *Import*, dropped onto the canvas, pasted, or sent in the chat, which places them with `import_pdf`. An Illustrator file (`.ai`) comes in by the PDF inside it, which Illustrator saves with *Create PDF Compatible File*, as it does unless that is turned off.
  - Lines, curves and rectangles come in mm as the PDF measures them, 1 pt being 25.4/72 mm, on a layer for each colour of their line, else of their fill, named by the colour where a page has more than one. Pictures come along where they lie, on a layer for raster engraving. The lines that the PDF draws in dashes come in solid on a layer of their own, such as *Birdhouse dashed*: a plan mostly folds along them, so score that layer rather than cut it.
  - A clip counts: a path that it hides stays out, and one that reaches beyond it comes in whole, which Promptline says.
  - A text comes in as outlines where the PDF holds its font. A text in a font that the PDF only names, such as Helvetica, has no outlines to take: it stays out, and Promptline names it, so that you set it again as a text of your own.
  - The first page lands on the plate shown, each further page on a plate of its own, up to 50 plates. What a hidden layer of the PDF holds stays out.
  - What Promptline changes it says in one message: dashed lines come in solid, patterns black, shadows and fading pictures without their transparency, and gradients, vertical text and pictures over 40 megapixels stay out.
- **Drawings from other programs:** an SVG or a project filled by the rule of even and odd keeps its holes open. Promptline turns each part inside an odd number of others against its outline, so that the canvas, the SVG and xTool Studio, which fill by the winding, leave the holes open, and every inner outline stays a line to cut. On a layer that cuts or scores, a drawing comes in as lines without a fill.
- **A DXF** comes in by its units, such as mm, inches or mils: its lines, polylines with their arcs, circles, arcs, ellipses and splines, as curves where path data has one for them, and the entities of its blocks wherever the drawing inserts them, turned, scaled, mirrored and in rows. Texts, hatches and dimensions stay out, which Promptline says.
- **Paths made clean:** *Clean Up Paths* in the context menu, or `normalize_paths` in the chat, does the same for paths that are there already, joins open parts whose ends meet, and takes away lines that lie on others of the same process, so that the laser runs along each line once. A cut stays beside an engraving of the same shape, and a locked path stays as it is.

### AI features for making things

| What you ask | What happens |
| --- | --- |
| "Make stickers of these" | a cut contour at a distance round each motif, for the C1 |
| "Make a stamp of this" | the design mirrored and raised in a frame, the rest engraved away, the frame cut out |
| "Is this ready for the laser?" | open paths, double lines, details finer than the kerf, overlaps, objects outside the working area |
| "A box 10 × 8 × 5 cm of 3 mm poplar" | the parts with finger joints, compensated for the kerf |
| "Fit these on one sheet" | the parts arranged on the material with the least waste |
| "Inlay this star in walnut" | a pocket in the base plate and an insert of the second material, the kerf of both made up for |

An inlay (*Make Inlay…*, `make_inlay`) takes a fit from tight to loose, rounds corners too sharp for the beam by its radius, pairs pockets and inserts by small engraved numbers, and nests the inserts onto a plate of their own.

### Images

A photo or a sketch becomes clean paths, a line drawing, a relief or layers to stack. Subjects are cut out, texts read and engravings prepared on your computer, and the picture model of your choice makes new pictures. [Pictures](pictures.md) says how, and which models Promptline uses.

### Other agents

Promptline runs an **MCP server** while it is open. Claude Desktop, Cursor or Claude Code in a terminal connect to it and use the same tools as the chat inside the app. You allow each client in the settings, by a name; it gets a token of its own then, and every change that it makes shows in the history under that name ([Agents over MCP](mcp.md#connect-an-agent-of-your-own)).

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
| Changes | every change is an operation, by hand or by the AI, and the window gets only what a step changed | undo and redo for free, each in a time that grows with the step, not with the drawing |
| Drawing | CanvasKit, Skia in WebAssembly, on WebGL, or in software without a graphics card | fast with many objects, and the path operations of Skia |
| Geometry | Skia's path operations, also for offsets | booleans and kerf compensation |
| Text | opentype.js | text to paths, which the laser and the cutter need |
| PDF | pdf.js of Mozilla, under the Apache License 2.0, in the main process | the paths, colours, text outlines and pictures of a PDF or an Illustrator file, true to size |
| Constraints | PlaneGCS, the solver of FreeCAD's sketches, in WebAssembly | points and sides that keep true while a path changes |
| Tracing | code of its own: curves fitted by Schneider's method, middle lines by that of Zhang and Suen | clean paths from pictures, whose arcs and circles are true ones |
| Models for pictures and speech | ONNX Runtime and Tesseract.js in workers of the window, on the graphics card or the processor | cutting out, line drawings, depth, 3D, text and dictation without an upload |
| 3D | three.js on WebGL, and SolidCraft beside it where it is installed | the piece turned and photographed before it is cut |
| Agents | the command-line tools of Claude Code and Codex, as processes of their own | the plans of the user, and no library of an AI provider inside the app |
| Tools for agents | one MCP server of the app | the same tools for the chat and for other clients |
| Project file | a zip with the document as JSON, its images and its chats | one file that keeps a design and its history |
| Loading | the window's code in chunks: the sheets used rarely, opentype.js and the solver of constraints load when first needed | the window starts with a quarter less to read |
| Long work | a thread of its own beside the main process, for packing a project, its copy after a crash, the checks of a large design, and reading an SVG, a DXF or a project of xTool Studio, the pictures of a PDF and what a file that comes in brings of findings | the window keeps answering while a project of many MB is packed, and Windows never calls it frozen |

A test compares the drawing of CanvasKit with the exported SVG, pixel by pixel, so that what you see is what the machine gets.

## Quality

- The core, the document, the operations, the geometry, the export, the MCP server and the agent bridge, is tested with every line, branch and function covered.
- The window is tested end to end with Playwright in Electron, and by the comparison of pixels.
- An end-to-end test opens two large projects with pictures and long chats, switches between their tabs and saves one, and fails where a tab takes long to show or the main process stops answering.
- Another adds 1500 paths in one step, undoes and redoes it and goes to another tab and back, and fails where a step takes long or the tab doesn't show its drawing at once.
- Every pull request builds the installers on Windows, macOS and Linux and starts the installed app, and every release carries them, attested, from which the installed app updates itself.
- The interface speaks English and German.
