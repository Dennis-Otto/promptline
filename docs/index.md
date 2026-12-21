---
description: "Promptline, the AI-first design app for the xTool X1 laser, the O1 printer and the C1 cutter: describe the part, and the chat with Claude Code or Codex draws it, parametric and in millimetres, checks it for the machine, builds it in 3D and opens it in xTool Studio."
hide:
  - navigation
  - toc
---

# Promptline

![The logo of Promptline](images/icon.svg){ width="96" align="right" }

<sub>Works with xTool Studio</sub>

**The AI-first design app for the xTool X1 laser, the O1 printer and the C1 cutter: describe the part, and the chat with Claude Code or Codex draws it, parametric and in millimetres, checks it for the machine, builds it in 3D and opens it in xTool Studio.**

You tell the chat what to make, and Claude Code or Codex draws it on the canvas with the tools of Promptline, while you keep working by hand. The artboard is the working area of your X1, O1 or C1, each layer says what the machine does, and *Open in xTool Studio* hands the design over with the power and speed of each layer. Promptline runs on Windows, macOS and Linux.

[:material-download: Download](https://github.com/Dennis-Otto/promptline/releases/latest){ .md-button .md-button--primary } [:material-laser-pointer: xTool devices](xtool-devices.md){ .md-button } [:material-function-variant: Parametric design](parametric.md){ .md-button } [:material-robot-outline: Agents over MCP](mcp.md){ .md-button } [:material-lightbulb-outline: Concept](concept.md){ .md-button }

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/clock.dark.gif">
  <img src="images/screenshots/clock.gif" alt="Promptline draws the kit of an astronomical clock on the working area of an xTool X1 from one message: the chat on the right sets the parameters, cuts a dial of 300 mm with holding tabs, engraves day, twilight and night in greys, scores the plate of an astrolabe for 50° north with its circles of altitude and azimuth, engraves the horizon, the tropics and twice twelve Roman hours, and lays out five involute wheels that mesh, with curved spokes, a Graham escape wheel, the pendulum with the name on its bob, the hands of the sun and the moon, a disc of the phases of the moon and a kerf test comb. It checks the drawing, and the material preview shows the kit in birch plywood as the laser makes it." width="1024">
</picture>

*One message, more than 120 steps of the agent: the kit of an astronomical clock on the 615 × 320 mm of an X1, in birch plywood, its wheels meshing. It is the sample project of the app.*

## What it does

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/diagrams/from-a-message-to-the-machine.dark.svg">
  <img src="images/diagrams/from-a-message-to-the-machine.svg" alt="From a message to the machine: You describe the part in the chat, in words, with a photo or with a sketch, on the computer or on the phone. Claude Code or Codex, with your own plan, draws it on the canvas of Promptline with its tools, parametric and in millimetres, and you keep working by hand. The check for the machine finds what would go wrong, and the agent fixes it. The piece shows in 3D before it is cut, assembled in Promptline or built in SolidCraft. Open in xTool Studio hands over each plate with the process and the settings of each layer, and xTool Studio runs the job on the X1, the O1 or the C1.">
</picture>

<div class="grid cards" markdown>

- :material-laser-pointer:{ .lg .middle } **Made for xTool**

    ---

    The working area of the X1, the O1 or the C1, a process for each layer, materials with their power, speed, passes and kerf, your own among them, with presets such as Dark for each process, and a project of xTool Studio at one click, which opens in Promptline as well.

- :material-chat-processing-outline:{ .lg .middle } **The chat draws, you decide**

    ---

    Claude Code or Codex with your own plan, with the tools of Promptline only. Write in between while it works, files too, to steer it at its next step. Its answers end with buttons for what you'll likely say next, such as the choices of a question it asks. Every step of the agent is a step of the history, kept or taken back at once.

- :material-function-variant:{ .lg .middle } **Parametric, like CAD**

    ---

    Parameters, formulas in every field, constraints, a feature tree, and parts such as boxes with finger joints, involute gears, living hinges and kerf test combs.

- :material-shield-check-outline:{ .lg .middle } **Checked before it burns**

    ---

    Open outlines, lines that burn twice, parts that cross, details finer than the machine, webs too thin to hold, holes that don't fit their pins and anything beyond its working area, found before the job.

- :material-cube-outline:{ .lg .middle } **The plates in 3D**

    ---

    The chat builds the parts as the piece they make, in SolidCraft as you watch: exactly as cut, as thick as the material, the engravings on their faces, hinges that turn. Promptline checks the model against the plates, shows it in the chat as pictures and GIFs, on the phone too, and takes changes made in 3D back into the plates ([3D in SolidCraft](mcp.md#3d-in-solidcraft)). Or turn the model in Promptline itself, in the window and on the phone, without SolidCraft ([3D in Promptline](mcp.md#3d-in-promptline)).

- :material-diamond-stone:{ .lg .middle } **Inside crystal**

    ---

    The X1 with its UV module engraves inside blocks of K9 crystal: photos, texts and shapes flat, as a relief or as a body, and models of 3D from a file, a description or a photo, which TripoSR makes here on the computer. The view in 3D shows the points in the glass ([inside a crystal](xtool-devices.md#inside-a-crystal)).

- :material-printer-outline:{ .lg .middle } **Print and cut**

    ---

    Every tool of the C1, vinyl in colours, iron-on templates and papercraft from 3D; prints of the O1 on top of each other and on many blanks, cut out by the X1 or the C1 by alignment marks. Several parts are experimental ([the xTool devices](xtool-devices.md)).

- :material-factory:{ .lg .middle } **Small production**

    ---

    Series from a list of names or a table of orders, each name fitted into the design where its text was and checked before anything is made, nesting by real shapes onto as many plates as the parts need, the time of the laser and the price per piece.

- :material-image-filter-black-white:{ .lg .middle } **Pictures that engrave well**

    ---

    Raster engraving at the lines per mm of the machine, with every method side by side before you choose, vectorizing for the laser, pictures from ChatGPT or the OpenAI API in a style for the laser, PDF and Illustrator files as vectors, and stickers with registration marks for the C1.

- :material-cellphone:{ .lg .middle } **On your phone**

    ---

    Promptline Lite: the chat and the canvas in the browser of your phone, in your home network, paired by a QR code, and on its home screen as an app: [write to the agent](phone.md) from the sofa, with photos from its camera.

</div>

## See it work

### A box that follows its material

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/box.dark.gif">
  <img src="images/screenshots/box.gif" alt="The chat makes a box of 160 × 100 × 70 mm with finger joints and a lid from 4 mm poplar, engraves a compass rose of two stars, a ring of 48 dots and words on an arc on the lid, keeps the rose on the middle of the lid and nests the six panels on the X1. Asked to make it for 6 mm poplar, it changes the thickness of the box: every finger grows, the outer sizes stay, and the rose stays on the lid." width="1024">
</picture>

The box keeps its sizes, its thickness and its kerf: one change of the thickness draws every finger again, and the rose stays on the middle of the lid wherever nesting puts it.

### A series for a whole makerspace, and what it costs

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/series.dark.gif">
  <img src="images/screenshots/series.gif" alt="The chat designs a hexagonal key ring of 3 mm acrylic with a hole and a name, makes a series of it for eighteen names, lays all eighteen side by side on the X1, each name in the middle of its tag, and answers with a table of what the sheet costs: material, laser time, setup, the total with its markup and the price of one key ring." width="1024">
</picture>

### As the laser makes it

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/look.dark.png">
  <img src="images/screenshots/look.png" alt="The sample project in the material preview: the kit of the astronomical clock on birch plywood with its grain, day, twilight and night of the dial burnt in greys under the lines of the astrolabe and the Roman hours, the meshing wheels with their curved spokes, the escape wheel, the pendulum, the hands and the disc of the moon; the layers panel beside it lists Hilfslinien, Himmel, Zifferblatt, Teile and Tag und Nacht with their processes and the power, speed and passes of each." width="1280">
</picture>

### Parametric to the core

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/features.dark.png">
  <img src="images/screenshots/features.png" alt="The Features panel of the sample project: the parameters Modul, Achse and Dicke, and each object that follows them, such as the five wheels whose module and bore are formulas, the comb whose material is the thickness, and the twice twelve hours that keep to the arbor of the dial." width="1280">
</picture>

[Parametric design](parametric.md) shows how parameters, formulas and constraints work.

### What a job takes and costs

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/price.dark.png">
  <img src="images/screenshots/price.png" alt="The inspector with nothing selected: the artboard of the X1 with the machines to choose, the length of the paths to cut, score and engrave, the time that the laser runs for the whole design, and the price with the quantity, the material, the laser time, the setup, and the price per piece and in total." width="1280">
</picture>

### Your xTool devices

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/devices.dark.png">
  <img src="images/screenshots/devices.png" alt="The sheet xTool devices, opened from the button in the title bar that names the device of the drawing: the X1 with its working area of 615 × 320 mm, the C1 with its mat of 304.8 × 304.8 mm and the O1 with its board of 330 × 420 mm, each with its address or that it isn't paired, and Pair a device with the field of an IP address." width="1280">
</picture>

[The xTool devices](xtool-devices.md) says what Promptline asks each device for, what moves, and what has been tested.

### A material test in one sheet

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/material-test.dark.png">
  <img src="images/screenshots/material-test.png" alt="The sheet Material test from the + menu: the material of the library and the process, the powers and the speeds from one value to another in so many rows and columns around the material's values, the passes, the size of a cell and the space between, and how many cells and how large the grid will be." width="1280">
</picture>

### Everything at hand

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/palette.dark.png">
  <img src="images/screenshots/palette.png" alt="The search of commands over the sample project with all of it selected, opened with Ctrl+K: for nest, the command Nest on the artboard, and the question to the chat." width="1280">
</picture>

Ctrl+K, or ⌘K on a Mac, or the magnifier in the title bar, finds every command that runs on the selection: those of the menus, of the +, of the inspector and of the context menu, by their names in English or German or another word for them, such as *QR*, *Stamp* or *depth map*, the ones used last first. Enter runs the first; what names no command goes to the chat, as do the recipes.

The inspector shows the few buttons that the selection needs most, and *More…* holds the rest by task: *Make*, *Arrange*, *Shape*, *Picture* and *Laser*; it stays open or closed as you left it. The + of the tools groups what it adds under *Shapes*, *Codes & text*, *Construction*, *Cards & paper*, *Tests* and *Insert*, and its search field finds a part as you type.

## Promptline and xTool Studio

| Promptline | xTool Studio |
| --- | --- |
| designing with the AI and by hand, parametric parts, tracing, pictures, the model in 3D | driving the machine, its camera and the alignment on the material |
| the process of each layer: cut, score, engrave, print, print and cut, and the module of the X1 | power, speed and passes of each material, fine-tuned, and the white and the varnish of the O1 |
| the check for the machine: kerf, open outlines, the working area | the preview, the focus and the start of the job |
| the handover: a project of xTool Studio for each plate, or SVG and DXF in mm | the import, the material, the job |

## Get started

1. Download the installer of your system from the [latest release](https://github.com/Dennis-Otto/promptline/releases/latest); [Releases and installers](releases.md) says what each file is for.
2. Install [Claude Code](https://docs.anthropic.com/en/docs/claude-code) or [Codex](https://github.com/openai/codex) and sign in with your own plan.
3. Start Promptline. At the first start, one sheet sets it up with everything chosen already: the language, your machine, and whether Claude Code or Codex is ready. Then a new tab asks *What do you want to make?*: type it into the chat, or take one of the parts that come without it. *Open the sample project* shows a finished design.

    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/start.dark.png">
      <img src="images/screenshots/start.png" alt="A new tab of Promptline on the working area of the X1: the start page asks What do you want to make?, with a field for the message, ideas for the chat such as Name plate, Coasters, Sticker from a photo, Key rings and Christmas ornament, parts made at once without the chat such as a Box with Finger Joints, a Cake Topper, a Material Test, a QR Code, an Icon and My Templates, and buttons that open the sample project or start empty; the chat waits on the right." width="1280">
    </picture>

4. When the design is ready, the button *Open in xTool Studio* in the title bar takes it over to xTool Studio.

A project that you saved, a file `.promptline`, opens with a double click, as the files of any other app do. Where Promptline runs already, it opens in a tab of its own.

xTool, xTool Studio, X1, O1 and C1 are names of xTool; Promptline is not made or endorsed by xTool.
