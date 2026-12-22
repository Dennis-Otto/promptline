<div align="center">

<img src="build/icon.svg" alt="The logo of Promptline: a prompt that becomes the line of a vector and ends in the spark of a laser" width="96" height="96">

# Promptline

<sub>Works with xTool Studio</sub>

**The AI-first design app for the xTool X1 laser, the O1 printer and the C1 cutter: describe the part, and the chat with Claude Code or Codex draws it, parametric and in millimetres, checks it for the machine, builds it in 3D and opens it in xTool Studio.**

[![Latest release](https://img.shields.io/github/v/release/Dennis-Otto/promptline?label=release)](https://github.com/Dennis-Otto/promptline/releases/latest)
[![Documentation](https://img.shields.io/badge/docs-website-526cfe?logo=materialformkdocs&logoColor=white)](https://dennis-otto.github.io/promptline/)
[![CI](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml)
[![Coverage 100 %](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](CONTRIBUTING.md)
[![CodeQL](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Dennis-Otto/promptline/badge)](https://scorecard.dev/viewer/?uri=github.com/Dennis-Otto/promptline)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18179/badge)](https://www.bestpractices.dev/projects/18179)
[![OpenSSF Baseline](https://www.bestpractices.dev/projects/18179/baseline)](https://www.bestpractices.dev/projects/18179)
[![REUSE](https://api.reuse.software/badge/github.com/Dennis-Otto/promptline)](https://api.reuse.software/info/github.com/Dennis-Otto/promptline)
[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)
[![issues: triaged by issue assistant](https://img.shields.io/badge/issues-triaged%20by%20issue%20assistant-blue)](https://dennis-otto.github.io/issue-assistant/)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%99%A5-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Dennis-Otto)

[**Download**](https://github.com/Dennis-Otto/promptline/releases/latest) · [**Documentation**](https://dennis-otto.github.io/promptline/) · [xTool devices](docs/xtool-devices.md) · [Parametric design](docs/parametric.md) · [3D in SolidCraft](docs/mcp.md#3d-in-solidcraft) · [On your phone](docs/phone.md) · [Agents over MCP](docs/mcp.md) · [Changelog](CHANGELOG.md) · [💛 Sponsor](https://github.com/sponsors/Dennis-Otto)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/clock.dark.gif">
  <img src="docs/images/screenshots/clock.gif" alt="Promptline draws the kit of an astronomical clock on the working area of an xTool X1 from one message: the chat on the right sets the parameters, cuts a dial of 300 mm with holding tabs, engraves day, twilight and night in greys, scores the plate of an astrolabe for 50° north with its circles of altitude and azimuth, engraves the horizon, the tropics and twice twelve Roman hours, and lays out five involute wheels that mesh, with curved spokes, a Graham escape wheel, the pendulum with the name on its bob, the hands of the sun and the moon, a disc of the phases of the moon and a kerf test comb. It checks the drawing, and the material preview shows the kit in birch plywood as the laser makes it." width="1024">
</picture>

*One message, more than 120 steps of the agent: the kit of an astronomical clock on the 615 × 320 mm of an X1, in birch plywood, its wheels meshing. It is the sample project of the app.*

**[Download for Windows, macOS or Linux](https://github.com/Dennis-Otto/promptline/releases/latest)**, free and open source; the installed app updates itself.

</div>

<sub>💛 If Promptline is useful to you, you can [support its development](https://github.com/sponsors/Dennis-Otto).</sub>

## Why Promptline

xTool Studio drives the machine. Promptline is where the design comes from: you say what you want to make, in words, with a photo or with a sketch, and Claude Code or Codex draws it on the canvas with the tools of Promptline, while you keep working by hand. What it hands to xTool Studio is ready for the machine.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/diagrams/from-a-message-to-the-machine.dark.svg">
  <img src="docs/images/diagrams/from-a-message-to-the-machine.svg" alt="From a message to the machine: You describe the part in the chat, in words, with a photo or with a sketch, on the computer or on the phone. Claude Code or Codex, with your own plan, draws it on the canvas of Promptline with its tools, parametric and in millimetres, and you keep working by hand. The check for the machine finds what would go wrong, and the agent fixes it. When you ask, SolidCraft builds the plates in 3D as the piece that they make. Open in xTool Studio hands over each plate with the process and the settings of each layer, and xTool Studio runs the job on the X1, the O1 or the C1.">
</picture>

- **Made for xTool.** The artboard is the working area of your machine: the bed of the X1 laser, a board of the O1 printer or a cup on its rotary attachment, or the mat of the C1 cutter. Each layer says what the machine does: cut, score, engrave as lines, engrave in greys, print, or print and cut, and on the X1 with which of its laser modules, such as the diode for engraving and the CO2 laser for cutting. *Open in xTool Studio* hands each plate over as a project of xTool Studio, with a profile for each process, and a project of xTool Studio, or an older one of xTool Creative Space (`.xcs`), opens in Promptline too, dropped onto the window or sent in the chat, with its layers, its values and its machine, each of its canvases on a plate of its own with its name.
- **Materials that remember what works.** A material sets the power, the speed, the passes and the kerf of each layer. Add your own materials, keep values that work as presets such as *Dark*, and teach the camera your material by an example photo.
- **The chat draws, you decide.** Claude Code or Codex runs with your own plan and only with the tools of Promptline, and the chat needs no key of an AI service; a key of OpenAI for pictures or of fal.ai for models of 3D, where you add one, stays sealed in the keychain of the system. Send it words, photos, PDFs or a sketch by hand, or the link of a project of Atomm, which it reads with its pictures, settings and comments and imports with your own sign-in, and write in between while it works, to steer its next step. A short, clear request about one picture, such as *stell das frei* or *als Strichzeichnung*, runs here at once with the same tool, without the agent and its quota. Every step of the agent is one step of the history, and after a turn you keep all its steps or take them back at once. Ask for variants, and it lays two or three side by side: a click on the one you like keeps it, and the others go. Its answers end with buttons for what you'll likely say next, a search finds any word of a long chat, and the pictures and PDFs that it made wait in one sheet.
- **Parametric, like a CAD program.** Parameters such as `thickness = 4 mm`, formulas in every field, constraints between shapes, a feature tree, and parametric parts: boxes with finger joints, involute gears, living hinges, dovetails, T-slots, slots and kerf test combs. *Make it for 6 mm poplar* changes one parameter, and every finger follows.
- **Checked before it burns.** The check of the machine finds open outlines to cut, lines that two objects share and the laser would follow twice, parts whose outlines cross or lie too close to cut apart, details finer than the machine makes, webs of material too thin to hold, as between a hole and the edge, holes that don't fit the axle or pin placed through them in 3D, engravings that the assembled piece hides, faces inward or shows upside down, and anything beyond its working area. A click on a finding shows its places on the canvas. After each turn, the agent gets what it broke back, to fix it.
- **In 3D before you cut.** The chat builds the plates as the piece that they make, in SolidCraft, a free CAD app, as you watch: each part exactly as the laser cuts it, as thick as the material, with its engravings on its faces, and lids that turn on their hinges. A large model doesn't hold the chat: the chat shows how many parts SolidCraft built so far, and the agent goes on asking while SolidCraft builds. Promptline checks the model against the plates, shows it in the chat as pictures and animations, makes assembly guides as a PDF with a picture of each step, and takes what you change in 3D back into the plates. The guide thinks along: before it draws, it checks every step against the model, that each part goes on once, in an order that you can build, lies right and is held once the piece is whole; each step counts what it puts on, and says what to hold until a later part holds it, and a map of the plates shows where each part lies by its letter. Its cover shows the finished piece in 3D. For a kit of many parts, the chat scores the letter of the guide onto each part, small, on a face that won't show once the piece is put together. Or turn the model in Promptline itself, without SolidCraft, in the window and on the phone: apart with a slider, each hinge with a slider of its own. Promptline also draws the pictures of a guide itself, as it makes the guide, every step in well under a second, lit with soft shadows so that the depth of the piece shows, the new parts in a muted blue, lifted the way that they go in, with slim arrows to where they go, as sober as a technical manual. And it draws product pictures of the piece before you cut it, for your shop or Instagram: the wood in its colour and grain, the engravings burnt in, in soft studio light on white, grey or clear, as a picture, a turn round the piece or its parts coming together, as a GIF or a video.
- **Inside crystal.** The X1 with its UV module engraves inside blocks of K9 crystal, and Promptline makes the cloud of points for it: photos, texts, SVGs and shapes flat, extruded, as a 2.5D relief or as a closed body, and real models of 3D, dropped into the chat as STL, OBJ, PLY, 3MF, AMF or GLB, built by the chat from a description or made of a photo, whose subject ISNet cuts out and TripoSR turns into a closed model here on the computer, or fal.ai online with a key of your own where you ask for it, and joined with each other and with the chat's shapes into one body, such as a figure on a base, each at the depth and size you ask for. The view in 3D shows the points in the glass of your block with its size in mm and turns freely, and the export writes the PLY for xTool Studio's *Inner engraving* ([inside a crystal](docs/xtool-devices.md#inside-a-crystal)).
- **Print and cut.** *(Several parts experimental.)* On the C1, each layer takes its tool: the blades, the ultrasonic knife, embossing, the hot foil pen or a pen, for vinyl in several colours, heat transfer vinyl, iron-on templates, cards, envelopes and papercraft unfolded from a model of 3D. The O1 prints a picture in passes on top of each other, colour, white and varnish, and one design onto every blank that the scan of its board finds; the X1 or the C1 then cuts the prints out by alignment marks ([the tools of the C1](docs/xtool-devices.md#the-tools-of-the-c1), [prints on top of each other](docs/xtool-devices.md#prints-on-top-of-each-other)).
- **Made for small production.** A series makes a copy for each name of a list or each row of a table of orders. *Prepare an Order* takes a CSV with a quantity per row, lays the copies out on as many plates as they need, says the laser time and the price, and saves one file for xTool Studio per plate. Nesting packs the parts by their real outlines, turned by the degree where they may, onto as many plates as they need, keeps the largest rest of the sheet for the next job and shows each layout as it tries it. The plates lie in rows on the canvas, each with its number and a name of your own, such as *Oak*, and the bar of the plates says what lies on each and how long it takes.
- **Pictures that engrave well.** Raster engraving at the lines per mm of the machine with Floyd–Steinberg, Jarvis–Judice–Ninke or Stucki, every method side by side before you choose; vectorizing for the laser, backgrounds made clear, the subject of a photo cut out by ISNet, one object of several cut out by a right click with SAM, photos drawn as clean lines by Informative Drawings, and the text of a sign or a label read by Tesseract and written in its place as text to engrave, all here on the computer and each taking what the other made, depth maps for relief engraving, pictures cut into layers to stack, pictures generated by ChatGPT through Codex, by the OpenAI API or Nano Banana of Google with a key of your own, or through OpenRouter with a sign-in in place of a key and its credit in the settings, each job with its price and within a budget of the month, in a style for the laser and changed only where you mark them, PDF and Illustrator files taken in as vectors, and stickers with a cut contour and registration marks for the C1.
- **Your devices in your network.** A photo of the bed of the X1 lies under the drawing in millimetres, with each piece of material and each clamp on it found, and the live video of its cameras plays under the design. The last scan of the mat of the C1, and the scan of the board of the O1 that xTool Studio keeps, lie under the drawing the same way, so that you place the design on the material. On any of them, *Cut around print* draws a cut line around each printed shape where it lies. Promptline never starts a job: the machine stays with xTool Studio.
- **On your phone.** Promptline Lite puts the chat, the canvas and the live video of the X1 into the browser of your phone, in your home network, paired by a QR code, and onto its home screen as an app: write to the agent from the sofa, with photos from its camera, keep or discard its steps, and hear when it is done. There is nothing to install from a store and nothing in the cloud.
- **A library at hand.** The + menu adds QR codes, DataMatrix and barcodes, material tests and kerf tests, and the free icons of Lucide, found by a word in English or German, such as *Herz*. Your own designs, such as a door sign, stay there as templates, and come back into any drawing with their fields filled in: the name for `{Name}`, the width for a parameter. A right click on a shape makes a rubber stamp of it, or an inlay whose insert fits its pocket.
- **Your other agents too.** Promptline runs an MCP server: Claude Code in a terminal, Claude Desktop or Cursor use the same tools as the chat, each with a token of its own.

## See it work

### A box that follows its material

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/box.dark.gif">
  <img src="docs/images/screenshots/box.gif" alt="The chat makes a box of 160 × 100 × 70 mm with finger joints and a lid from 4 mm poplar, engraves a compass rose of two stars, a ring of 48 dots and words on an arc on the lid, keeps the rose on the middle of the lid and nests the six panels on the X1. Asked to make it for 6 mm poplar, it changes the thickness of the box: every finger grows, the outer sizes stay, and the rose stays on the lid." width="1024">
</picture>

The box keeps its sizes, its thickness and its kerf: one change of the thickness draws every finger again, and the rose stays on the middle of the lid wherever nesting puts it.

### A series for a whole makerspace, and what it costs

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/series.dark.gif">
  <img src="docs/images/screenshots/series.gif" alt="The chat designs a hexagonal key ring of 3 mm acrylic with a hole and a name, makes a series of it for eighteen names, lays all eighteen side by side on the X1, each name in the middle of its tag, and answers with a table of what the sheet costs: material, laser time, setup, the total with its markup and the price of one key ring." width="1024">
</picture>

One design with `{Name}` in its text, a copy for each line of the list, laid out on the sheet, and the price of the sheet as a table.

### As the laser makes it

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/look.dark.png">
  <img src="docs/images/screenshots/look.png" alt="The sample project in the material preview: the kit of the astronomical clock on birch plywood with its grain, day, twilight and night of the dial burnt in greys under the lines of the astrolabe and the Roman hours, the meshing wheels with their curved spokes, the escape wheel, the pendulum, the hands and the disc of the moon; the layers panel beside it lists Hilfslinien, Himmel, Zifferblatt, Teile and Tag und Nacht with their processes and the power, speed and passes of each." width="1280">
</picture>

The material preview shows the design as it comes off the bed: the colour and the grain of the material, the burn of each engraving. The layers carry the process and the values of the machine.

### Parametric to the core

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/features.dark.png">
  <img src="docs/images/screenshots/features.png" alt="The Features panel of the sample project: the parameters Modul, Achse and Dicke, and each object that follows them, such as the five wheels whose module and bore are formulas, the comb whose material is the thickness, and the twice twelve hours that keep to the arbor of the dial." width="1280">
</picture>

The feature tree shows the parameters and everything that follows them: here the module of every wheel, the arbors and the thickness that the kerf comb tests.

### What a job takes and costs

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/price.dark.png">
  <img src="docs/images/screenshots/price.png" alt="The inspector with nothing selected: the artboard of the X1 with the machines to choose, the length of the paths to cut, score and engrave, the time that the laser runs for the whole design, and the price with the quantity, the material, the laser time, the setup, and the price per piece and in total." width="1280">
</picture>

*Quote…* reckons a quote for a count of pieces from your own rates, markup and VAT and the prices of your materials: per plate and machine, with assembly and the totals of one piece and of all, saved as a PDF, and the chat gives it when asked what a design costs or what to charge ([a quote for a job](docs/xtool-devices.md#a-quote-for-a-job)).

### Your xTool devices

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/devices.dark.png">
  <img src="docs/images/screenshots/devices.png" alt="The sheet xTool devices, opened from the button in the title bar that names the device of the drawing: the X1 with its working area of 615 × 320 mm, the C1 with its mat of 304.8 × 304.8 mm and the O1 with its board of 330 × 420 mm, each with its address or that it isn't paired, and Pair a device with the field of an IP address." width="1280">
</picture>

The button in the title bar names the device that the drawing is set up for. A click on another one sets the artboard to its working area; pairing takes the button on the device. [The xTool devices](docs/xtool-devices.md) says what Promptline asks each one for, and what has been tested.

### A material test in one sheet

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/material-test.dark.png">
  <img src="docs/images/screenshots/material-test.png" alt="The sheet Material test from the + menu: the material of the library and the process, the powers and the speeds from one value to another in so many rows and columns around the material's values, the passes, the size of a cell and the space between, and how many cells and how large the grid will be." width="1280">
</picture>

A grid of every power with every speed around the values of your material, each cell on a layer of its own with its values, labelled, which xTool Studio takes over as it is. Lasered there, a click on the best cell and *Save as Preset…* keep its values as a preset of the material, such as *Dark*; a kerf test does the same for the kerf, and brings every box and kit of the design that makes up for a kerf of its own to the one that fits, in one step.

### Every command at hand

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/palette.dark.png">
  <img src="docs/images/screenshots/palette.png" alt="The search of commands over the sample project with all of it selected, opened with Ctrl+K: for nest, the command Nest on the artboard, and the question to the chat." width="1280">
</picture>

Ctrl+K, or ⌘K on a Mac, or the magnifier in the title bar, finds every command that runs on the selection, from the menus, the +, the inspector and the context menu, by its name in English or German or another word for it, such as *QR*, *Stamp* or *depth map*. Enter runs it, and what names no command goes to the chat.

## Promptline and xTool Studio

| Promptline | xTool Studio |
| --- | --- |
| designing with the AI and by hand, parametric parts, tracing, pictures, the model in 3D | driving the machine, its camera and the alignment on the material |
| the process of each layer: cut, score, engrave, print, print and cut, and the module of the X1 | power, speed and passes of each material, fine-tuned, and the white and the varnish of the O1 |
| the check for the machine: kerf, open outlines, the working area | the preview, the focus and the start of the job |
| the handover: a project of xTool Studio for each plate, or SVG and DXF in mm | the import, the material, the job |

[Decision 0031](docs/decisions/0031-promptline-complements-xtool-studio.md) records why Promptline leaves the job to xTool Studio.

## Installation

Download the installer of your system from the [latest release](https://github.com/Dennis-Otto/promptline/releases/latest): the `.exe` for Windows, the `.dmg` for macOS on Apple silicon or on Intel, or the `.AppImage` for Linux. The installed app updates itself from every new release; [docs/releases.md](docs/releases.md) says what each file is for and how to open an unsigned installer.

The chat needs [Claude Code](https://docs.anthropic.com/en/docs/claude-code) or [Codex](https://github.com/openai/codex), installed and signed in with your own plan. Promptline starts them with its own tools only; the [concept](docs/concept.md) explains how. For the plates in 3D, install SolidCraft, a free CAD app, beside it; Promptline starts it when the chat builds a model.

To run it from the code, in a window of Electron:

```sh
npm ci --ignore-scripts
npm start
```

## First steps

1. Start Promptline. At the first start, one sheet sets it up with everything chosen already: the language, your machine, and whether Claude Code or Codex is ready.
2. A new tab asks *What do you want to make?*: type it into the chat, or take one of the ideas. *Open the sample project* shows a finished design.

    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/start.dark.png">
      <img src="docs/images/screenshots/start.png" alt="A new tab of Promptline on the working area of the X1: the start page asks What do you want to make?, with a field for the message, ideas for the chat such as Name plate, Coasters, Sticker from a photo, Key rings and Christmas ornament, parts made at once without the chat such as a Box with Finger Joints, a Cake Topper, a Material Test, a QR Code, an Icon and My Templates, and buttons that open the sample project or start empty; the chat waits on the right." width="1280">
    </picture>

3. Talk to the chat until the design is right, and change it by hand where you like. Under each task, the chat says how long it took and how much of the limits of your Claude or ChatGPT plan it used, and under the field what is left of them ([What a task costs](docs/check-and-chat.md#what-a-task-costs)). Where a limit stops a task, the chat goes on with it by itself once the limit starts anew, or the other agent takes over with a click ([When a limit stops the agent](docs/check-and-chat.md#when-a-limit-stops-the-agent)). Pair your machine in the sheet *xTool devices* to lay a photo or a scan of the material under the drawing.
4. When the design is ready, *Open in xTool Studio* in the title bar takes it over to xTool Studio, where you start the job.

A project that you saved, a file `.promptline`, opens with a double click, as the files of any other app do. To write to the agent from your phone, choose **File > Phone…** and scan the QR code, as [On your phone](docs/phone.md) shows.

## What's new

The latest releases brought, among much else:

- **[1.42](https://github.com/Dennis-Otto/promptline/releases/tag/v1.42.0):** engraving inside K9 crystal with the X1, with models of 3D from a file, a description or a photo, cut out by ISNet and made by TripoSR here or by fal.ai online, and joined with shapes into one body.
- **[1.41](https://github.com/Dennis-Otto/promptline/releases/tag/v1.41.0):** a finer zoom, and a field of the zoom in the status bar.
- **[1.40](https://github.com/Dennis-Otto/promptline/releases/tag/v1.40.0):** product pictures of the piece before you cut it, as a picture, a turn round it or its parts coming together.
- **[1.39](https://github.com/Dennis-Otto/promptline/releases/tag/v1.39.0):** a task that a limit of your plan stops goes on by itself once the limit starts anew, or with the other agent.
- **[1.38](https://github.com/Dennis-Otto/promptline/releases/tag/v1.38.0):** projects of Atomm by their link, a quote for each job, a kerf test offered before the first big cut, and parts at an angle in 3D.
- **[1.35](https://github.com/Dennis-Otto/promptline/releases/tag/v1.35.0) to [1.37](https://github.com/Dennis-Otto/promptline/releases/tag/v1.37.0):** what each task cost and what is left of your plan, the pictures of assembly guides drawn in Promptline itself, the letters of a guide on the parts, and a check of engravings that the assembled piece hides.
- **[1.30](https://github.com/Dennis-Otto/promptline/releases/tag/v1.30.0) to [1.34](https://github.com/Dennis-Otto/promptline/releases/tag/v1.34.0):** the X1, the O1 and the C1 in one project, hinges, latches and number locks, every tool of the C1, prints on top of each other and on many blanks with the O1, printing on the O1 and cutting on the X1 or the C1 by alignment marks, papercraft from 3D, and scans started from Promptline.
- **[1.25](https://github.com/Dennis-Otto/promptline/releases/tag/v1.25.0) to [1.29](https://github.com/Dennis-Otto/promptline/releases/tag/v1.29.0):** PDF and Illustrator files as vectors, the model in 3D turned in Promptline itself, and pictures in a style for the laser, changed only where you mark them.

[CHANGELOG.md](CHANGELOG.md) lists every change of every release.

## Documentation

The [website](https://dennis-otto.github.io/promptline/) has every guide:

- [Concept](docs/concept.md): what Promptline is for and how it is built
- [Parametric design](docs/parametric.md): parameters, formulas, parts and constraints
- [xTool devices](docs/xtool-devices.md): the X1, the O1 and the C1 in your network, the plates of a drawing, and engraving inside a crystal
- [Agents over MCP](docs/mcp.md): the tools of the chat, the plates [in 3D in SolidCraft](docs/mcp.md#3d-in-solidcraft), and Claude Code, Claude Desktop and Cursor with the tools of Promptline
- [The check and the chat](docs/check-and-chat.md): the findings of the check with their places, areas kept free, how the chat checks the work of the agent, what each task cost, and how a task goes on after a limit
- [On your phone](docs/phone.md): Promptline Lite, the chat, the canvas and the live video in the browser of your phone
- [Releases and installers](docs/releases.md) and the [security design](docs/security.md)
- [Performance](docs/performance.md): how fast Promptline is with a large project, what is slow and what to change first
- [Roadmap](docs/roadmap.md): what each version brought, what comes next, and what Promptline will not do

## Development

Every change goes through a pull request whose title follows [Conventional Commits](https://www.conventionalcommits.org/), with commits that are signed off (`git commit -s`) and signed (`git commit -S`). The checks of the CI run locally with

```sh
bash scripts/check.sh
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the set-up and the rules. The screenshots of this README come from the app itself: `bash scripts/screenshots.sh` builds it in a container and lets a stand-in for Claude Code draw with the real tools, as [test/pictures/](test/pictures/demo-agent.mjs) shows. The diagram is a picture of its Mermaid source in [docs/diagrams/](docs/diagrams/from-a-message-to-the-machine.mmd), which `bash scripts/diagrams.sh` draws.

## Releases

The release bot keeps a pull request for the next release open, with the version and the changelog from the merged pull requests. Merging it publishes the release, with the installers, its SBOM and a signed provenance; [CHANGELOG.md](CHANGELOG.md) lists every change.

## Support and security

Questions and problems: see [SUPPORT.md](SUPPORT.md). *Report a Problem…* in the menu of Promptline copies its last errors for a bug report, without paths, addresses or serial numbers. Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) describes.

## License

AGPL-3.0-or-later; see [LICENSE](LICENSE). Every file names its license in the machine-readable form of [REUSE](https://reuse.software). xTool, xTool Studio, X1, O1 and C1 are names of xTool; Promptline is not made or endorsed by xTool.
