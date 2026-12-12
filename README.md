<div align="center">

<img src="build/icon.svg" alt="The logo of Promptline: a prompt that becomes the line of a vector and ends in the spark of a laser" width="96" height="96">

# Promptline

**The AI-first design app for xTool lasers and cutters. Describe the part, and the chat draws it: parametric, in millimetres, checked for the machine and ready for xTool Studio.**

[![Latest release](https://img.shields.io/github/v/release/Dennis-Otto/promptline?label=release)](https://github.com/Dennis-Otto/promptline/releases/latest)
[![Documentation](https://img.shields.io/badge/docs-website-526cfe?logo=materialformkdocs&logoColor=white)](https://dennis-otto.github.io/promptline/)
[![CI](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml)
[![Coverage 100 %](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](CONTRIBUTING.md)
[![CodeQL](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Dennis-Otto/promptline/badge)](https://scorecard.dev/viewer/?uri=github.com/Dennis-Otto/promptline)
[![REUSE](https://api.reuse.software/badge/github.com/Dennis-Otto/promptline)](https://api.reuse.software/info/github.com/Dennis-Otto/promptline)
[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)
[![issues: triaged by issue assistant](https://img.shields.io/badge/issues-triaged%20by%20issue%20assistant-blue)](https://dennis-otto.github.io/issue-assistant/)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%99%A5-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Dennis-Otto)

[**Download**](https://github.com/Dennis-Otto/promptline/releases/latest) · [**Documentation**](https://dennis-otto.github.io/promptline/) · [xTool devices](docs/xtool-devices.md) · [Parametric design](docs/parametric.md) · [Agents over MCP](docs/mcp.md) · [Changelog](CHANGELOG.md) · [💛 Sponsor](https://github.com/sponsors/Dennis-Otto)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/clock.dark.gif">
  <img src="docs/images/screenshots/clock.gif" alt="Promptline draws the kit of an astronomical clock on the working area of an xTool X1 from one message: the chat on the right sets the parameters, cuts a dial of 300 mm with holding tabs, engraves day, twilight and night in greys, scores the plate of an astrolabe for 50° north with its circles of altitude and azimuth, engraves the horizon, the tropics and twice twelve Roman hours, and lays out five involute wheels that mesh, with curved spokes, a Graham escape wheel, the pendulum with the name on its bob, the hands of the sun and the moon, a disc of the phases of the moon and a kerf test comb. It checks the drawing, and the material preview shows the kit in birch plywood as the laser makes it." width="1024">
</picture>

*One message, more than 120 steps of the agent: the kit of an astronomical clock on the 615 × 320 mm of an X1, in birch plywood, its wheels meshing. It is the sample project of the app.*

**[Download for Windows, macOS or Linux](https://github.com/Dennis-Otto/promptline/releases/latest)**, free and open source; the installed app updates itself.

</div>

<sub>💛 If Promptline is useful to you, you can [support its development](https://github.com/sponsors/Dennis-Otto).</sub>

## Why Promptline

xTool Studio drives the machine. Promptline is where the design comes from: you say what you want to make, Claude Code or Codex draws it on the canvas with the tools of Promptline, and you keep working by hand. What it hands to xTool Studio is ready to cut.

- **Made for xTool.** The artboard is the working area of your X1, O1 or C1, and each layer says what the machine does: cut, score, engrave as lines, engrave in greys, or print and cut. A material sets the power, the speed, the passes and the kerf of each layer, as the X1 starts on it; add your own materials, keep values that work as presets such as *Dark*, and teach the camera your material by an example photo. *Open in xTool Studio* hands the design over as a project of xTool Studio, with a profile for each process, and a project of xTool Studio opens in Promptline too, dropped onto the window or sent in the chat, with its layers, its values and its machine.
- **The chat draws, you decide.** Claude Code or Codex runs with your own plan and only with the tools of Promptline; Promptline stores no key of an AI service. Every step of the agent is one step of the history, and after a turn you keep all its steps or take them back at once. Ask for variants, and it lays two or three side by side: a click on the one you like keeps it, and the others go.
- **Parametric, like a CAD program.** Parameters such as `thickness = 4 mm`, formulas in every field, constraints between shapes, a feature tree, and parametric parts: boxes with finger joints, involute gears, living hinges, dovetails, T-slots, slots and kerf test combs. *Make it for 6 mm poplar* changes one parameter, and every finger follows.
- **Checked before it burns.** The check of the machine finds open outlines to cut, lines that two objects share and the laser would follow twice, parts whose outlines cross, details finer than the machine makes, and anything beyond its working area. After each turn, the agent gets what it broke back, to fix it.
- **Made for small production.** A series makes a copy for each name of a list or each row of a table of orders; *Prepare an Order* takes a CSV with a quantity per row, lays the copies out on as many plates as they need, says the laser time and the price, and saves one file for xTool Studio per plate; nesting packs the parts by their real outlines, turned by the degree where they may, keeps the largest rest of the sheet for the next job and shows each layout as it tries it, and what doesn't fit on one plate goes onto the next, side by side on the canvas, where the bar of the plates says what lies on each and how long it takes, and xTool Studio opens one plate after the other; the inspector says how long the laser runs and what a job costs per piece.
- **Pictures that engrave well.** Raster engraving at the lines per mm of the machine with Floyd–Steinberg, Jarvis–Judice–Ninke or Stucki, vectorizing for the laser, pictures generated by ChatGPT through Codex, and stickers with a cut contour and registration marks for the C1.
- **Your devices in your network.** A photo of the bed of the X1 and the last scan of the mat of the C1 lie under the drawing in millimetres, so that you place the design on the material. Promptline never starts a job: the machine stays with xTool Studio.
- **A library at hand.** The free icons of Lucide, found by a word in English or German, such as *Herz*, come in as outlines to cut or engrave. Your own designs, such as a door sign, stay there as templates, and come back into any drawing with their fields filled in: the name for `{Name}`, the width for a parameter.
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
  <img src="docs/images/screenshots/price.png" alt="The inspector with nothing selected: the artboard of the X1, the time that the laser runs for the whole design, and the price calculator with the quantity, the material, the laser time, the setup and the markup, and the price per piece and in total." width="1280">
</picture>

### Your xTool devices

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/devices.dark.png">
  <img src="docs/images/screenshots/devices.png" alt="The sheet xTool devices, opened from the button in the title bar that names the device of the drawing: the X1 with its working area of 615 × 320 mm and the C1 with its mat of 304.8 mm, each with its address or that it isn't paired, and Pair a device." width="1280">
</picture>

The button in the title bar names the device that the drawing is set up for. A click on another one sets the artboard to its working area; pairing takes the button on the device. [The xTool devices](docs/xtool-devices.md) says what Promptline asks each one for, and what has been tested.

### A material test in one sheet

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/material-test.dark.png">
  <img src="docs/images/screenshots/material-test.png" alt="The sheet Material test from the + menu: the material of the library and the process, the powers and the speeds from one value to another in so many rows and columns around the material's values, the passes, the size of a cell and the space between, and how many cells and how large the grid will be." width="1280">
</picture>

A grid of every power with every speed around the values of your material, each cell on a layer of its own with its values, labelled, which xTool Studio takes over as it is. Lasered there, a click on the best cell and *Save as Preset…* keep its values as a preset of the material, such as *Dark*; a kerf test does the same for the kerf.

## Promptline and xTool Studio

| Promptline | xTool Studio |
| --- | --- |
| designing with the AI and by hand, parametric parts, tracing, pictures | driving the machine, its camera and the alignment on the material |
| the process of each layer: cut, score, engrave, print and cut | power, speed and passes of each material, fine-tuned |
| the check for the machine: kerf, open outlines, the working area | the preview, the focus and the start of the job |
| the handover: a project of xTool Studio, or SVG and DXF in mm | the import, the material, the job |

[Decision 0031](docs/decisions/0031-promptline-complements-xtool-studio.md) records why Promptline leaves the job to xTool Studio.

## Installation

Download the installer of your system from the [latest release](https://github.com/Dennis-Otto/promptline/releases/latest): the `.exe` for Windows, the `.dmg` for macOS or the `.AppImage` for Linux. The installed app updates itself from every new release; [docs/releases.md](docs/releases.md) says what each file is for and how to open an unsigned installer.

The chat needs [Claude Code](https://docs.anthropic.com/en/docs/claude-code) or [Codex](https://github.com/openai/codex), installed and signed in with your own plan. Promptline starts them with its own tools only; the [concept](docs/concept.md) explains how.

To run it from the code, in a window of Electron:

```sh
npm ci --ignore-scripts
npm start
```

## Documentation

The [website](https://dennis-otto.github.io/promptline/) has every guide:

- [Concept](docs/concept.md): what Promptline is for and how it is built
- [Parametric design](docs/parametric.md): parameters, formulas, parts and constraints
- [xTool devices](docs/xtool-devices.md): the X1, the O1 and the C1 in your network
- [Agents over MCP](docs/mcp.md): Claude Code, Claude Desktop and Cursor with the tools of Promptline
- [Releases and installers](docs/releases.md) and the [security design](docs/security.md)

## Development

Every change goes through a pull request whose title follows [Conventional Commits](https://www.conventionalcommits.org/), with commits that are signed off (`git commit -s`) and signed (`git commit -S`). The checks of the CI run locally with

```sh
bash scripts/check.sh
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the set-up and the rules. The pictures of this README come from the app itself: `bash scripts/screenshots.sh` builds it in a container and lets a stand-in for Claude Code draw with the real tools, as [test/pictures/](test/pictures/demo-agent.mjs) shows.

## Releases

The release bot keeps a pull request for the next release open, with the version and the changelog from the merged pull requests. Merging it publishes the release, with the installers, its SBOM and a signed provenance; [CHANGELOG.md](CHANGELOG.md) lists every change.

## Support and security

Questions and problems: see [SUPPORT.md](SUPPORT.md). *Report a Problem…* in the menu of Promptline copies its last errors for a bug report, without paths, addresses or serial numbers. Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) describes.

## License

AGPL-3.0-or-later; see [LICENSE](LICENSE). Every file names its license in the machine-readable form of [REUSE](https://reuse.software). xTool, xTool Studio, X1, O1 and C1 are names of xTool; Promptline is not made or endorsed by xTool.
