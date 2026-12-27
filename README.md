<div align="center">

<img src="build/icon.svg" alt="The logo of Promptline: a prompt that becomes the line of a vector and ends in the spark of a laser" width="96" height="96">

# Promptline

**Describe a part in the chat. Claude Code or Codex draws it in millimetres, checks it for your xTool X1, O1 or C1, shows it in 3D and opens it in xTool Studio.**

Free and open source · Windows, macOS and Linux, in English and German · the chat runs on your own plan of Claude or ChatGPT; drawing by hand works without one

[![Latest release](https://img.shields.io/github/v/release/Dennis-Otto/promptline?label=release)](https://github.com/Dennis-Otto/promptline/releases/latest)
[![Documentation](https://img.shields.io/badge/docs-website-526cfe?logo=materialformkdocs&logoColor=white)](https://dennis-otto.github.io/promptline/)
[![CI](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/ci.yml)
[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-blue)](LICENSE)

[**Download**](https://github.com/Dennis-Otto/promptline/releases/latest) · [**What you need**](#what-you-need-and-what-it-costs) · [**Your first project**](docs/first-project.md) · [Documentation](https://dennis-otto.github.io/promptline/) · [Changelog](CHANGELOG.md) · [💛 Sponsor](https://github.com/sponsors/Dennis-Otto) · [Deutsch](README.de.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/clock.dark.gif">
  <img src="docs/images/screenshots/clock.gif" alt="From one message, the chat draws the kit of an astronomical clock onto the working area of an X1: dial, wheels, pendulum and hands, then shown in birch plywood." width="1024">
</picture>

*One message, more than 120 steps of the agent: the kit of an astronomical clock on the 615 × 320 mm of an X1, in birch plywood, its wheels meshing. It is the sample project of the app.*

</div>

## What you can make

**[A chest that you take apart in 3D](docs/3d.md)** before you cut it, and **[a lantern, photographed for your shop](docs/3d.md#product-pictures)** before it is cut:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/apart.dark.gif">
  <img src="docs/images/screenshots/apart.gif" alt="A tool chest of poplar in the 3D view, its six panels taken apart by a slider, turned, and put together again." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/product.dark.png">
  <img src="docs/images/screenshots/product.jpg" alt="A product picture of a lantern of walnut, its walls a lattice of stars, its joints dark from the laser." width="400">
</picture>

**[An armillary sphere inside K9 crystal](docs/xtool-devices.md#inside-a-crystal)**, and **[the assembly guide that comes with a box](docs/3d.md#assembly-guides)**:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/crystal.dark.gif">
  <img src="docs/images/screenshots/crystal.gif" alt="A block of crystal turning once: an armillary sphere of tiny points in it, 50° N below, and its sizes in mm along its edges." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/guide.dark.png">
  <img src="docs/images/screenshots/guide.png" alt="Two pages of an assembly guide: the cover with the finished box, and steps with the new parts in blue and arrows." width="400">
</picture>

**[Stickers for the C1](docs/xtool-devices.md#sticker-sheets)**, each with a tab to peel it, and **[key fobs on the board of the O1](docs/xtool-devices.md#series-on-the-board)**, each printed where it lies:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/stickers.dark.png">
  <img src="docs/images/screenshots/stickers.png" alt="A sheet of round stickers with mountains at sunset, each with a cut line and a small tab, and a registration mark at the corner." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/blanks.dark.png">
  <img src="docs/images/screenshots/blanks.png" alt="Key fobs of maple laid by hand on the board of the O1, each with the same print, turned as the fob lies." width="400">
</picture>

**[A photo in every raster method](docs/pictures.md#raster-engraving)** before you burn it, and **[all of it on your phone](docs/phone.md)**:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/compare.dark.png">
  <img src="docs/images/screenshots/compare.png" alt="One photo of mountains engraved on birch in eight raster methods side by side, from grey to halftone." width="400">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/phone.dark.png">
  <img src="docs/images/screenshots/phone.png" alt="Three pages of Promptline on a phone: the chat, the lid of the chest as lasered, and the chest in 3D." width="400">
</picture>

## What you need, and what it costs

Promptline costs nothing and asks for no account.

- **A machine:** an xTool X1, O1 or C1. You can design, check and look at a piece in 3D before you own one.
- **A computer:** Windows 10 or newer, 64-bit, macOS 13 or newer, or Linux on an x86-64 processor.
- **xTool Studio,** which runs the job. xTool offers it [for Windows and macOS, not for Linux](https://support.xtool.com/article/2403). On Linux, *Save xTool Files…* writes the project, which you open in xTool Studio on another computer.
- **For the chat, one of these two:**
  - **Claude Code,** with a paid plan of Claude, from Pro on. [The free plan doesn't include it](https://code.claude.com/docs/en/setup#authenticate).
  - **Codex,** signed in with your ChatGPT. OpenAI says [which plan includes how much](https://learn.chatgpt.com/docs/pricing).

The chat uses the limits of that plan, and says after each task how much of them it took. Without either, you draw by hand: boxes with finger joints, gears, QR codes and the other parts of the **+** menu, nesting, the check, the 3D view and the handover to xTool Studio all work.

Only what you ask for costs more, such as new pictures with a key of your own. Promptline [shows their price and keeps to a budget](docs/pictures.md#what-pictures-cost).

## What it does

xTool Studio drives the machine. Promptline is where the design comes from: you say what you want to make, the agent draws it on the canvas, and you keep working by hand. What it hands over is ready for the machine.

- **Made for xTool.** The artboard is your machine's working area, and every layer carries its process and its values. *Open in xTool Studio* hands over each plate as a project, and asks first where a layer has no power and speed ([xTool devices](docs/xtool-devices.md)).
- **The chat draws, you decide.** Type or [dictate](docs/check-and-chat.md#dictate-a-message), send photos, PDFs or a sketch, steer the agent while it works, and keep or take back every answer ([the check and the chat](docs/check-and-chat.md)).
- **Parametric, like CAD.** Parameters, formulas, constraints, finger joints, gears and hinges: 4 mm becomes 6 mm by one number ([parametric design](docs/parametric.md)).
- **Checked before it burns.** Open outlines, double lines, webs too thin to hold and holes that don't fit their pins, each one click away on the canvas ([the check](docs/check-and-chat.md)).
- **In 3D before you cut.** Turn the assembled piece, take it apart, get an assembly guide as a PDF and product pictures for your shop, of mugs, crystals and night lights too, and a preview that your customer approves ([in 3D](docs/3d.md)).
- **From a sentence to a kit.** *A birdhouse for tits, 20 cm high*: the chat says where the boards are, and Promptline makes the fingers, tabs and slots, lays the parts onto plates and puts them together in 3D ([in your words](docs/3d.md#a-piece-of-boards-in-your-words)).
- **From a 3D model to a kit.** Drop an STL or a 3MF onto the window: it comes apart into boards with fingers and slots, or into layers ([a 3D model in flat parts](docs/3d.md#a-3d-model-in-flat-parts)).
- **Looks things up.** Send the chat a link, or ask how large a Raspberry Pi is: it searches the web, reads pages with their plans and pictures, and names its source ([research on the web](docs/check-and-chat.md#research-on-the-web)).
- **Inside crystal.** Photos, texts and 3D models as a cloud of points in K9 glass, for the X1 with its UV module ([inside a crystal](docs/xtool-devices.md#inside-a-crystal)).
- **Round a cup.** Cups, tumblers and bottles drawn as they stand, for the rotary attachment of the O1 and, still experimental, of the X1 ([round a cup](docs/xtool-devices.md#round-a-cup-on-the-x1)). A picture goes all the way round, and nobody sees where it begins ([all the way round](docs/pictures.md#all-the-way-round-a-cup)).
- **Print and cut.** Every tool of the C1 and prints of the O1 in passes, cut out by the X1 or the C1. Several parts are experimental ([on several devices](docs/xtool-devices.md#a-project-on-several-devices)), and a guide leads you through [a test of each on your own](docs/xtool-devices.md#a-checklist-for-the-first-tests).
- **Small production.** Names and orders from a list, nested onto as many plates as they need, with the time, the price and a quote as a PDF ([small production](docs/features.md#small-production)). A book of your orders knows what is due, and which file really ran with which values ([orders](docs/orders.md)).
- **Your workshop in view.** Tumblers, crystals and slates measured once and taken with a click, and a stock that knows your sheets and offcuts, lays a small job onto the smallest offcut that takes it, and says what to buy again ([your blanks](docs/editor.md#your-blanks), [your stock](docs/editor.md#your-stock)).
- **Pictures that engrave well.** Subjects cut out, line drawings, text read and every dither method compared, all on your computer. *Print this over the whole canvas* fills it from edge to edge ([pictures](docs/pictures.md)).
- **One sign for every family.** Mark the name in a finished design, and Promptline draws another one in its place, in the same look, while the rest stays exactly as it is ([another name in a design](docs/pictures.md#another-name-in-a-design)). A whole list of names comes the same way, read side by side and laid onto the plates ([many names](docs/pictures.md#many-names-in-a-design)).
- **On your phone.** The chat, the canvas and the live video of the X1 in your home network, paired by a QR code ([on your phone](docs/phone.md)).
- **For your other agents.** An MCP server gives Claude Code in a terminal, Claude Desktop and Cursor the tools of the chat ([agents over MCP](docs/mcp.md)).

[What Promptline does](docs/features.md) has all of it, theme by theme.

## See it work

### A chest that follows its material

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/box.dark.gif">
  <img src="docs/images/screenshots/box.gif" alt="The chat draws a tool chest with finger joints, a compass rose and a name plate, lays its panels onto the X1, and makes it anew for thicker plywood." width="1024">
</picture>

A chest of 220 × 140 × 90 mm from 4 mm poplar, with a compass rose on its lid, a name plate on its front and hand holes in its sides. *Make it for 6 mm poplar* changes one number: every finger is drawn again, the outer sizes stay, and the rose stays on the middle of the lid.

### A 3D model that becomes a kit

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/flat-parts.dark.gif">
  <img src="docs/images/screenshots/flat-parts.gif" alt="A birdhouse sent as a 3D model to the chat, taken apart into seven boards with fingers on the plate of the X1, which then come together in the 3D view." width="1024">
</picture>

Send a 3MF, an STL or another 3D file, such as a model that Claude built in its app, and it comes apart into boards for the laser. The model had no joints: where two boards met, both got fingers ([a 3D model in flat parts](docs/3d.md#a-3d-model-in-flat-parts)).

### A 3D model that becomes paper

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/papercraft.dark.gif">
  <img src="docs/images/screenshots/papercraft.gif" alt="A lampshade sent as an OBJ file to the chat, unfolded into one piece with coloured faces, tabs, folds and numbered edges, on the mat of the C1." width="1024">
</picture>

Send an OBJ or another 3D file to the chat, and it unfolds into as few pieces as the mat of the C1 takes: each face in its colour, tabs to glue, folds to press, and the same number on both sides of each edge ([papercraft from 3D](docs/xtool-devices.md#papercraft-from-3d)).

### A series for a whole makerspace, and what it costs

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/series.dark.gif">
  <img src="docs/images/screenshots/series.gif" alt="The chat designs a hexagonal key ring, makes one for each of forty names, lays them out on the X1 and answers with a table of what the sheet costs." width="1024">
</picture>

One design with `{Name}` in its text, a copy for each of forty names, laid out on the sheet, and the price as a table: material, laser time, setup, the total with its markup, and the price of one key ring. *Quote…* makes a quote of it as a PDF ([a quote for a job](docs/xtool-devices.md#a-quote-for-a-job)).

### As the laser makes it

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/look.dark.png">
  <img src="docs/images/screenshots/look.png" alt="The clock in the material preview, on birch plywood with its grain, and beside it the layers with their processes, power, speed and passes." width="1280">
</picture>

The material preview shows the design as it comes off the bed: the colour and the grain of the material, the burn of each engraving in its grey. The layers carry the process and the values of the machine.

More pictures stand in the guides: [the number lock](docs/3d.md#hinges-latches-and-locks), [the check](docs/check-and-chat.md#findings-with-their-places), [the live video under the design](docs/xtool-devices.md#live-video), [vinyl in colours](docs/xtool-devices.md#vinyl-in-colours) and [three drafts to choose from](docs/check-and-chat.md#drafts-to-choose-from).

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/diagrams/from-a-message-to-the-machine.dark.svg">
  <img src="docs/images/diagrams/from-a-message-to-the-machine.svg" alt="From a message to the machine: You describe the part in the chat, in words, with a photo or with a sketch, on the computer or on the phone. Claude Code or Codex, with your own plan, draws it on the canvas of Promptline with its tools, parametric and in millimetres, and you keep working by hand. The check for the machine finds what would go wrong, and the agent fixes it. The piece shows in 3D before it is cut, assembled in Promptline or built in SolidCraft. Open in xTool Studio hands over each plate with the process and the settings of each layer, and xTool Studio runs the job on the X1, the O1 or the C1.">
</picture>

### Promptline and xTool Studio

| Promptline | xTool Studio |
| --- | --- |
| designing with the AI and by hand, parametric parts, tracing, pictures, the model in 3D | driving the machine, its camera and the alignment on the material |
| the process of each layer: cut, score, engrave, print, print and cut, and the module of the X1 | power, speed and passes of each material, fine-tuned, and the white and the varnish of the O1 |
| the check for the machine: kerf, open outlines, the working area | the preview, the focus and the start of the job |
| the handover: a project of xTool Studio for each plate, or SVG and DXF in mm | the import, the material, the job |

[Decision 0031](docs/decisions/0031-promptline-complements-xtool-studio.md) records why Promptline leaves the job to xTool Studio.

## Installation

Download the installer of your system from the [latest release](https://github.com/Dennis-Otto/promptline/releases/latest):

- **Windows:** the file that ends in `.exe`
- **macOS:** `mac-arm64.dmg` for Apple silicon (M1 and later), `mac-x64.dmg` for Intel
- **Linux:** the file that ends in `.AppImage`

The installers have no signature of Microsoft or Apple yet, so your system warns of them once. [Open an unsigned installer](docs/releases.md#open-an-unsigned-installer) says what to click. The installed app updates itself from every new release, on macOS with a download by hand until it is signed.

The chat needs [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://github.com/openai/codex). Where Claude Code is missing, the first start offers to install it and to sign in, in a terminal that you see. Promptline starts them with its own tools only; the [concept](docs/concept.md) explains how.

[SolidCraft](https://github.com/tangency-labs/solidcraft), a free CAD app, is optional: with it beside Promptline, the chat [builds the plates as a CAD model](docs/3d.md#build-the-design-in-solidcraft) too.

To run it from the code, in a window of Electron, with Node 24 or newer:

```sh
npm ci --ignore-scripts
npm start
```

## First steps

1. Start Promptline. At the first start, one sheet sets it up with everything chosen already: the language, your machine, and whether Claude Code or Codex is ready.
2. A new tab asks *What do you want to make?*: type it into the chat, or take one of the ideas. *Open the sample project* shows a finished design.

    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/images/screenshots/start.dark.png">
      <img src="docs/images/screenshots/start.png" alt="The start page of a new tab: What do you want to make?, ideas for the chat, parts that come at once, and the sample project." width="1280">
    </picture>

3. Talk to the chat until the design is right, and change it by hand where you like. Pair your machine in the sheet *xTool devices* to lay a photo or a scan of the material under the drawing.
4. When the design is ready, *Open in xTool Studio* in the title bar takes it over to xTool Studio, where you start the job.

[Your first project](docs/first-project.md) goes through a box step by step, with the chat or by hand. A project that you saved, a file `.promptline`, opens with a double click. To write to the agent from your phone, choose **File > Phone…** and scan the QR code.

## What's new

- **[1.53](https://github.com/Dennis-Otto/promptline/releases/tag/v1.53.0):** a part larger than the machine in pieces that join, devices found again at a new address, and a damaged project that opens with what is left of it.
- **[1.52](https://github.com/Dennis-Otto/promptline/releases/tag/v1.52.0):** an imported SVG or DXF that knows what to cut, score and engrave, a kit fitted to the thickness of your board, and the kerf of each laser module.
- **[1.51](https://github.com/Dennis-Otto/promptline/releases/tag/v1.51.0):** Claude Code installed from the setup, a preview while a picture becomes lines for the laser, and buttons that say their names.
- **[1.50](https://github.com/Dennis-Otto/promptline/releases/tag/v1.50.0):** earlier versions of a project, a check that fixes findings with a click, blocks of a DXF, sums and units in every length, and sizes measured on the phone.
- **[1.49](https://github.com/Dennis-Otto/promptline/releases/tag/v1.49.0):** a kit of boards from a sentence, a 3D model that comes apart into flat parts, research on the web, round cups on the X1, and a guided test of your own devices.
- **[1.48](https://github.com/Dennis-Otto/promptline/releases/tag/v1.48.0):** a page for each task on the website, a check for marks that the laser burns over a cut, and chapters in assembly guides.

[The roadmap](docs/roadmap.md) tells what each version brought and what comes next, and [CHANGELOG.md](CHANGELOG.md) lists every change.

## Documentation

The [website](https://dennis-otto.github.io/promptline/) has every guide:

- **Start:** [what Promptline does](docs/features.md), [your first project](docs/first-project.md) and [when something goes wrong](docs/troubleshooting.md)
- **Draw:** [working by hand](docs/editor.md) with every shortcut, [parametric design](docs/parametric.md), [pictures](docs/pictures.md), [in 3D before you cut](docs/3d.md) and [one library on every computer](docs/library.md)
- **Chat:** [the check and the chat](docs/check-and-chat.md), [on your phone](docs/phone.md) and [agents over MCP](docs/mcp.md)
- **Make:** [xTool devices](docs/xtool-devices.md), with [plates](docs/xtool-devices.md#several-plates), [material tests](docs/xtool-devices.md#material-tests), [crystal](docs/xtool-devices.md#inside-a-crystal), [cups](docs/xtool-devices.md#round-a-cup-on-the-x1) and [the C1](docs/xtool-devices.md#cutting-on-the-c1)
- **Behind it:** [concept](docs/concept.md), [performance](docs/performance.md), [security design](docs/security.md), [releases and installers](docs/releases.md), [roadmap](docs/roadmap.md) and [decisions](docs/decisions/README.md)

## Development

[![Coverage 100 %](https://img.shields.io/badge/coverage-100%25-brightgreen.svg)](CONTRIBUTING.md)
[![CodeQL](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml/badge.svg)](https://github.com/Dennis-Otto/promptline/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Dennis-Otto/promptline/badge)](https://scorecard.dev/viewer/?uri=github.com/Dennis-Otto/promptline)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18179/badge)](https://www.bestpractices.dev/projects/18179)
[![OpenSSF Baseline](https://www.bestpractices.dev/projects/18179/baseline)](https://www.bestpractices.dev/projects/18179)
[![REUSE](https://api.reuse.software/badge/github.com/Dennis-Otto/promptline)](https://api.reuse.software/info/github.com/Dennis-Otto/promptline)
[![issues: triaged by issue assistant](https://img.shields.io/badge/issues-triaged%20by%20issue%20assistant-blue)](https://dennis-otto.github.io/issue-assistant/)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%99%A5-db61a2?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Dennis-Otto)

Every change goes through a pull request whose title follows [Conventional Commits](https://www.conventionalcommits.org/), with commits that are signed off (`git commit -s`) and signed (`git commit -S`). The checks of the CI run locally with

```sh
bash scripts/check.sh
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the set-up and the rules. The pictures of this README come from the app itself: `bash scripts/screenshots.sh` builds it in a container and lets a stand-in for Claude Code draw with the real tools, scene by scene as [test/pictures/scenes.mjs](test/pictures/scenes.mjs) tells it. The diagram is a picture of its Mermaid source in [docs/diagrams/](docs/diagrams/from-a-message-to-the-machine.mmd), which `bash scripts/diagrams.sh` draws.

## Releases

The release bot keeps a pull request for the next release open, with the version and the changelog from the merged pull requests. Merging it publishes the release, with the installers, its SBOM and a signed provenance; [CHANGELOG.md](CHANGELOG.md) lists every change.

## Support and security

Questions and problems: see [SUPPORT.md](SUPPORT.md). *Report a Problem…* in the menu of Promptline copies its last errors for a bug report, without paths, addresses or serial numbers. Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) describes.

## License

AGPL-3.0-or-later; see [LICENSE](LICENSE). Every file names its license in the machine-readable form of [REUSE](https://reuse.software). xTool, xTool Studio, X1, O1 and C1 are names of xTool; Promptline is not made or endorsed by xTool.
