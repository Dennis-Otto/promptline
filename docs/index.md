---
title: AI design app for the xTool X1, O1 and C1
description: "Promptline: describe a part in the chat, and Claude Code or Codex draws it in millimetres, checks it for the xTool X1, O1 or C1, shows it in 3D and opens it in xTool Studio."
hide:
  - navigation
  - toc
---

# Promptline

![The logo of Promptline](images/icon.svg){ width="96" align="right" }

**Describe a part in the chat. Claude Code or Codex draws it in millimetres, checks it for your xTool X1, O1 or C1, shows it in 3D and opens it in xTool Studio.**

Free and open source, for Windows, macOS and Linux. The chat runs on your own plan of Claude or ChatGPT; drawing by hand works without one. [What you need, and what it costs](#get-started).

[:material-download: Download](https://github.com/Dennis-Otto/promptline/releases/latest){ .md-button .md-button--primary } [:material-rocket-launch-outline: Your first project](first-project.md){ .md-button } [:material-format-list-bulleted: What it does](features.md){ .md-button }

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/clock.dark.gif">
  <img src="images/screenshots/clock.gif" alt="From one message, the chat draws the kit of an astronomical clock onto the working area of an X1: dial, wheels, pendulum and hands, then shown in birch plywood." width="1024">
</picture>

*One message, more than 120 steps of the agent: the kit of an astronomical clock on the 615 × 320 mm of an X1, in birch plywood, its wheels meshing. It is the sample project of the app.*

## What you can make

<div class="grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem" markdown>

<div markdown>

**[A chest that you take apart in 3D before you cut it](3d.md)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/apart.dark.gif">
  <img src="images/screenshots/apart.gif" alt="A tool chest of poplar in the 3D view, its six panels taken apart by a slider, turned, and put together again." width="830">
</picture>

</div>

<div markdown>

**[A lantern, photographed for your shop before it is cut](3d.md#product-pictures)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/product.dark.png">
  <img src="images/screenshots/product.jpg" alt="A product picture of a lantern of walnut, its walls a lattice of stars, its joints dark from the laser." width="1600">
</picture>

</div>

<div markdown>

**[An armillary sphere inside K9 crystal](xtool-devices.md#inside-a-crystal)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/crystal.dark.gif">
  <img src="images/screenshots/crystal.gif" alt="A block of crystal turning once: an armillary sphere of tiny points in it, 50° N below, and its sizes in mm along its edges." width="830">
</picture>

</div>

<div markdown>

**[The assembly guide that comes with a box](3d.md#assembly-guides)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/guide.dark.png">
  <img src="images/screenshots/guide.png" alt="Two pages of an assembly guide: the cover with the finished box, and steps with the new parts in blue and arrows." width="1200">
</picture>

</div>

<div markdown>

**[Stickers for the C1, each with a tab to peel it](xtool-devices.md#sticker-sheets)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/stickers.dark.png">
  <img src="images/screenshots/stickers.png" alt="A sheet of round stickers with mountains at sunset, each with a cut line and a small tab, and a registration mark at the corner." width="1140">
</picture>

</div>

<div markdown>

**[Key fobs on the board of the O1, each printed where it lies](xtool-devices.md#series-on-the-board)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/blanks.dark.png">
  <img src="images/screenshots/blanks.png" alt="Key fobs of maple laid by hand on the board of the O1, each with the same print, turned as the fob lies." width="1140">
</picture>

</div>

<div markdown>

**[A photo in every raster method before you burn it](pictures.md#raster-engraving)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/compare.dark.png">
  <img src="images/screenshots/compare.png" alt="One photo of mountains engraved on birch in eight raster methods side by side, from grey to halftone." width="828">
</picture>

</div>

<div markdown>

**[The chat, the drawing and the model on your phone](phone.md)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/phone.dark.png">
  <img src="images/screenshots/phone.png" alt="Three pages of Promptline on a phone: the chat, the lid of a chest as lasered, and the chest in 3D." width="1200">
</picture>

</div>

</div>

## What it does

<div class="grid cards" markdown>

- :material-laser-pointer:{ .lg .middle } **Made for xTool**

    ---

    The working area of the X1, the O1 or the C1, a process and values for each layer, and a project of xTool Studio at one click, which opens in Promptline as well ([xTool devices](xtool-devices.md)).

- :material-chat-processing-outline:{ .lg .middle } **The chat draws, you decide**

    ---

    Claude Code or Codex with your own plan. Send words, photos, PDFs or a sketch, steer the agent while it works, and keep or take back every answer ([the check and the chat](check-and-chat.md)).

- :material-function-variant:{ .lg .middle } **Parametric, like CAD**

    ---

    Parameters, formulas in every field, constraints, a feature tree, and parts such as boxes with finger joints, gears and living hinges ([parametric design](parametric.md)).

- :material-shield-check-outline:{ .lg .middle } **Checked before it burns**

    ---

    Open outlines, lines that burn twice, webs too thin to hold and holes that don't fit their pins, found before the job, each with its place ([the check](check-and-chat.md#findings-with-their-places)).

- :material-cube-outline:{ .lg .middle } **In 3D before you cut**

    ---

    Turn the assembled piece, in the window and on the phone, take it apart, and get assembly guides and product pictures of it. A 3D model from a file comes apart into flat parts ([in 3D](3d.md)).

- :material-diamond-stone:{ .lg .middle } **Inside crystal**

    ---

    The X1 with its UV module engraves photos, texts and 3D models inside blocks of K9 crystal, seen in 3D in the glass first ([inside a crystal](xtool-devices.md#inside-a-crystal)).

- :material-cup-outline:{ .lg .middle } **Round a cup**

    ---

    Cups, tumblers and bottles drawn as they stand, printed by the O1 or engraved by the X1 on their rotary attachments, the X1's experimental ([round a cup](xtool-devices.md#round-a-cup-on-the-x1)). A picture goes all the way round, and nobody sees where it begins ([all the way round](pictures.md#all-the-way-round-a-cup)).

- :material-printer-outline:{ .lg .middle } **Print and cut**

    ---

    Every tool of the C1, vinyl in colours, papercraft from 3D, and prints of the O1 cut out by the X1 or the C1. Several parts are experimental ([on several devices](xtool-devices.md#a-project-on-several-devices)).

- :material-factory:{ .lg .middle } **Small production**

    ---

    Series from a list of names or a table of orders, nesting onto as many plates as the parts need, the time, the price and a quote ([series and orders](features.md#small-production)).

- :material-image-filter-black-white:{ .lg .middle } **Pictures that engrave well**

    ---

    Subjects cut out, line drawings, text read and every dither method side by side, on your computer; new pictures by the model of your choice ([pictures](pictures.md)).

- :material-cellphone:{ .lg .middle } **On your phone**

    ---

    The chat, the canvas and the live video of the X1 in the browser of your phone, in your home network, paired by a QR code ([on your phone](phone.md)).

- :material-bookshelf:{ .lg .middle } **A library at hand**

    ---

    QR codes and barcodes, material tests, the free icons of Lucide, and your own designs as templates whose fields you fill in ([working by hand](editor.md#templates-and-recipes)), the same [on every computer](library.md).

- :material-robot-outline:{ .lg .middle } **For your other agents**

    ---

    An MCP server gives Claude Code in a terminal, Claude Desktop and Cursor the tools of the chat, each with a token of its own ([agents over MCP](mcp.md)).

</div>

[What Promptline does](features.md) has all of it, theme by theme.

## See it work

### A chest that follows its material

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/box.dark.gif">
  <img src="images/screenshots/box.gif" alt="The chat draws a tool chest with finger joints, a compass rose and a name plate, lays its panels onto the X1, and makes it anew for thicker plywood." width="1024">
</picture>

A chest of 220 × 140 × 90 mm from 4 mm poplar, with a compass rose on its lid, a name plate on its front and hand holes in its sides. *Make it for 6 mm poplar* changes one number: every finger is drawn again, the outer sizes stay, and the rose stays on the middle of the lid.

### A model of 3D that becomes a kit

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/flat-parts.dark.gif">
  <img src="images/screenshots/flat-parts.gif" alt="A birdhouse sent as a 3D model to the chat, taken apart into seven boards with fingers on the plate of the X1, which then come together in the 3D view." width="1024">
</picture>

Send a 3MF, an STL or another file of 3D, such as one that Claude built in its app, and it comes apart into boards for the laser. The model had no joints: where two boards met, both got fingers ([a 3D model in flat parts](3d.md#a-3d-model-in-flat-parts)).

### A model of 3D that becomes paper

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/papercraft.dark.gif">
  <img src="images/screenshots/papercraft.gif" alt="A lampshade sent as an OBJ file to the chat, unfolded into one piece with coloured faces, tabs, folds and numbered edges, on the mat of the C1." width="1024">
</picture>

Send an OBJ or another file of 3D to the chat, and it unfolds into as few pieces as the mat of the C1 takes: each face in its colour, tabs to glue, folds to press, and the same number on both sides of each edge ([papercraft from 3D](xtool-devices.md#papercraft-from-3d)).

### A series for a whole makerspace, and what it costs

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/series.dark.gif">
  <img src="images/screenshots/series.gif" alt="The chat designs a hexagonal key ring, makes one for each of forty names, lays them out on the X1 and answers with a table of what the sheet costs." width="1024">
</picture>

One design with `{Name}` in its text, a copy for each of forty names, laid out on the sheet, and the price as a table: material, laser time, setup, the total with its markup, and the price of one key ring. *Quote…* makes a quote of it as a PDF ([a quote for a job](xtool-devices.md#a-quote-for-a-job)).

### As the laser makes it

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/look.dark.png">
  <img src="images/screenshots/look.png" alt="The clock in the material preview, on birch plywood with its grain, and beside it the layers with their processes, power, speed and passes." width="1280">
</picture>

The material preview shows the design as it comes off the bed: the colour and the grain of the material, the burn of each engraving in its grey. The layers carry the process and the values of the machine.

More pictures stand in the guides: [the number lock](3d.md#hinges-latches-and-locks), [the check](check-and-chat.md#findings-with-their-places), [the live video under the design](xtool-devices.md#live-video), [vinyl in colours](xtool-devices.md#vinyl-in-colours) and [three drafts to choose from](check-and-chat.md#drafts-to-choose-from).

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/diagrams/from-a-message-to-the-machine.dark.svg">
  <img src="images/diagrams/from-a-message-to-the-machine.svg" alt="From a message to the machine: You describe the part in the chat, in words, with a photo or with a sketch, on the computer or on the phone. Claude Code or Codex, with your own plan, draws it on the canvas of Promptline with its tools, parametric and in millimetres, and you keep working by hand. The check for the machine finds what would go wrong, and the agent fixes it. The piece shows in 3D before it is cut, assembled in Promptline or built in SolidCraft. Open in xTool Studio hands over each plate with the process and the settings of each layer, and xTool Studio runs the job on the X1, the O1 or the C1.">
</picture>

### Promptline and xTool Studio

| Promptline | xTool Studio |
| --- | --- |
| designing with the AI and by hand, parametric parts, tracing, pictures, the model in 3D | driving the machine, its camera and the alignment on the material |
| the process of each layer: cut, score, engrave, print, print and cut, and the module of the X1 | power, speed and passes of each material, fine-tuned, and the white and the varnish of the O1 |
| the check for the machine: kerf, open outlines, the working area | the preview, the focus and the start of the job |
| the handover: a project of xTool Studio for each plate, or SVG and DXF in mm | the import, the material, the job |

## Get started

Promptline costs nothing and asks for no account. You need:

- **A computer:** Windows 10 or newer, 64-bit, macOS 13 or newer, or Linux on an x86-64 processor.
- **For the job, xTool Studio** and an X1, an O1 or a C1. xTool offers Studio [for Windows and macOS, not for Linux](https://support.xtool.com/article/2403). Designing, the check and the 3D view work without either.
- **For the chat, one of two:** [Claude Code](https://code.claude.com/docs/en/setup) with a paid plan of Claude, from Pro on, or [Codex](https://github.com/openai/codex) signed in with your ChatGPT ([what each plan includes](https://learn.chatgpt.com/docs/pricing)). The chat uses the limits of that plan. Without either, you draw by hand.

Then three steps:

1. Download the installer of your system from the [latest release](https://github.com/Dennis-Otto/promptline/releases/latest); [Releases and installers](releases.md) says what each file is for and how to open it.
2. Start Promptline. Where Claude Code is missing, the first start installs it in a terminal that you see, and signs you in in your browser.
3. Make [your first project](first-project.md), a box with an engraved lid, in ten steps.

Something doesn't work? [When something goes wrong](troubleshooting.md) helps.

xTool, xTool Studio, X1, O1 and C1 are names of xTool; Promptline is not made or endorsed by xTool.
