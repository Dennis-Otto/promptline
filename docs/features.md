---
description: "Everything Promptline does, by theme: xTool machines, materials, the chat, parametric design, the check, 3D, crystal, print and cut, small production, pictures, devices, the phone, the library and other agents."
---

# What Promptline does

An overview by theme, each with the page that goes deeper. If you want to try it right away, take [your first project](first-project.md).

## Made for xTool

The artboard is the working area of your machine: the bed of the X1 laser, a board of the O1 printer, a cup on the rotary attachment of either, or the mat of the C1 cutter. Everything measures in millimetres.

Each layer says what the machine does: cut, score, engrave as lines, engrave in greys, print, or print and cut. On the X1 it also says with which laser module, such as the diode for engraving and the CO2 laser for cutting.

*Open in xTool Studio* hands each plate over as a project of xTool Studio, with a profile for each process. The way back works too: a project of xTool Studio (`.xs`), or an older one of xTool Creative Space (`.xcs`), opens in Promptline, dropped onto the window or sent in the chat. Its layers, its values and its machine come along, and each of its canvases lands on a plate of its own with its name.

More: [xTool devices](xtool-devices.md).

## Materials that remember what works

A material sets the power, the speed, the passes and the kerf of each layer. Promptline brings some, and you add your own.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/material-test.dark.gif">
  <img src="images/screenshots/material-test.gif" alt="The sheet Material test, then its grid of seven powers and nine speeds, and a cell of it saved as the preset Dark." width="1024">
</picture>

- **Presets** keep values that work under a name, such as *Dark*.
- **Tests** find these values: a grid of every power with every speed for engraving, scoring or cutting, and a comb that tells the kerf. A click on the best cell or slot keeps it, and the design takes the measured kerf in one step.
- **Example photos** teach the camera of the X1 your material, so that a photo of the bed suggests it.

More: [Material tests](xtool-devices.md#material-tests).

## The chat draws, you decide

Claude Code or Codex runs with your own plan and with the tools of Promptline. The chat needs no key of an AI service. Where you add a key for pictures or 3D models, it stays sealed in the keychain of your system.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/variants.dark.png">
  <img src="images/screenshots/variants.png" alt="Three drafts of a sign for a reading room side by side in birch, a plate, an arch with laurel and a round one, each with its button." width="1094">
</picture>

- **Send it anything that helps:** words, photos, PDFs, drawings, or a sketch by hand. The link of a project of Atomm, xTool's community, works too: the chat reads it with its pictures, settings and comments, and imports it with your own sign-in.
- **Say it.** Click the microphone and speak: your words are written into the message here on your computer, to read before you send them ([dictate a message](check-and-chat.md#dictate-a-message)).
- **It looks things up.** Send a link or ask: the chat searches, reads pages, and takes their pictures, plans and models into the drawing, with its source ([research on the web](check-and-chat.md#research-on-the-web)).
- **Steer it.** Write in between while it works, and it reads that at its next step.
- **Take it back.** Every step of the agent is one step of the history, and all steps of an answer go back at once.
- **Compare.** Ask for variants, and it lays two or three side by side. A click keeps the one you like, and the others go.
- **At once, without the agent.** A short, clear request, such as *remove the background*, *turn it into vectors*, *mirror it*, *make a product picture* or *open it in xTool Studio*, runs on your computer and costs nothing of your plan.
- **Find it again.** Answers end with buttons for what you'll likely say next, a search finds any word of a long chat, and the pictures and PDFs that it made wait in one sheet.
- **Your plan in sight.** Under each task, the chat says what it used of the limits of your plan. Where a limit stops a task, it goes on by itself once the limit starts anew, or the other agent takes over.

More: [The check and the chat](check-and-chat.md).

## Parametric, like a CAD program

Parameters such as `thickness = 4 mm`, formulas in every field, constraints between points and sides, and a tree that shows what follows what.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/features.dark.png">
  <img src="images/screenshots/features.png" alt="The panel Features: the parameters of the clock, and below them each object that follows them, such as the wheels whose module is a formula." width="1280">
</picture>

Parts keep their numbers: boxes with finger joints, involute gears, living hinges, dovetails, T-slots, slots and kerf test combs. *Make it for 6 mm poplar* changes one parameter, and every finger follows.

More: [Parametric design](parametric.md).

## Checked before it burns

The check for the machine looks at the drawing after each step and names what would go wrong:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/check.dark.png">
  <img src="images/screenshots/check.png" alt="Four findings of the check in a gearbox, the first chosen: a red ring where two wheels lie 0.4 mm apart, and the answer of the chat." width="1280">
</picture>

- open outlines to cut, and what would be cut or engraved twice, each with a button that fixes it;
- parts whose outlines cross, such as the letters of a script, or lie too close to cut apart, and anything beyond the working area, off the material or over a hole in it;
- materials that no laser may burn, such as PVC;
- details finer than the machine makes, and webs of material too thin to hold, as between a hole and the edge;
- holes that don't fit the axle or pin placed through them in 3D;
- engravings that the assembled piece hides, turns inward or shows upside down.

A click on a finding shows its places on the canvas. After each turn, the agent gets what it broke back, to fix it.

More: [The check and the chat](check-and-chat.md).

## In 3D before you cut

The parts on the plates go together as the piece that they make, as thick as the material, with their engravings on their faces and lids that turn on their hinges.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/lock.dark.gif">
  <img src="images/screenshots/lock.gif" alt="A box in the 3D view: the four discs of its number lock turn to the code, the bar drops, and the lid opens on its hinge." width="830">
</picture>

- **In Promptline,** in the window and on the phone: turn the model, take it apart with a slider, move each hinge with a slider of its own.
- **From a sentence to a kit.** Describe a birdhouse, a shelf or an organizer in the chat: it comes as boards with fingers, tabs and slots, on plates and together in 3D ([a piece of boards in your words](3d.md#a-piece-of-boards-in-your-words)).
- **From a 3D model.** An STL, 3MF, OBJ or GLB comes apart into flat parts: boards with their holes, fingers and slots where the model had none, and layers of what is round, on plates and together again in 3D ([a 3D model in flat parts](3d.md#a-3d-model-in-flat-parts)).
- **Assembly guides.** The chat makes them as a PDF with the finished piece on the cover and a 3D picture of each step, sober as a technical manual, and the phone shows them step by step. The guide thinks along: it checks every step against the model, counts the parts of each step, says what to hold until a later part holds it, and maps the plates by the letters of the parts. For a kit of many parts, it scores the letter of the guide onto each part, small, on a face that won't show in the finished piece.
- **[Product pictures](3d.md#product-pictures)** for your shop or Instagram before anything is made: a box in the colour and grain of its wood, a mug, a tumbler or a glass with the design round it, a crystal, a canvas on the wall, a sign, or a night light that glows in the dark. In soft studio light, as a picture, a turn or the parts coming together, as a GIF or a video, all drawn here on the computer.
- **In SolidCraft,** a free CAD app that you install beside it: the chat builds the model as you watch, checks it against the plates, and takes what you change in 3D back into the plates. A large model doesn't hold up the chat, which shows how many parts are built.
- **Hinges, latches and number locks** come as kits sized by your material.

More: [In 3D before you cut](3d.md).

## Inside crystal

The X1 with its UV module engraves inside blocks of K9 crystal, and Promptline makes the cloud of points for it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/crystal.dark.gif">
  <img src="images/screenshots/crystal.gif" alt="A block of crystal turning once: an armillary sphere of tiny points in it, 50° N below, and its sizes in mm along its edges." width="830">
</picture>

- **Photos, texts, SVGs and shapes** go in flat, extruded, as a relief or as a closed body, each at the depth and the size you ask for.
- **3D models** come from a file (STL, OBJ, PLY, 3MF, AMF or GLB), from a description that the chat builds, or from a photo. ISNet cuts its subject out and TripoSR makes a closed model of it on your computer, or fal.ai online with a key of your own where you ask for it.
- **Joined.** Models and shapes become one body, such as a figure on a base.
- **Seen first.** The view in 3D shows the points in the glass of your block, with its size in mm, and turns freely. The export writes the file for *Inner engraving* of xTool Studio.

More: [Inside a crystal](xtool-devices.md#inside-a-crystal).

## Print and cut

Several of these parts are experimental: they follow what xTool Studio does and haven't all run on a real machine yet. *Test My Devices…* leads you through [a test of each on your own devices](xtool-devices.md#a-checklist-for-the-first-tests), step by step, and a test that passed takes the mark away.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/vinyl.dark.png">
  <img src="images/screenshots/vinyl.png" alt="A sign in vinyl of three colours, a mat for each: the sun in orange, the ridge in navy, the name in red, with the same marks." width="1172">
</picture>

- **The C1** takes its tool for each layer: the blades, the ultrasonic knife, embossing, the hot foil pen or a pen. That makes vinyl in several colours, heat transfer vinyl, iron-on templates, sticker sheets, cards, envelopes, and papercraft unfolded from a 3D model.
- **The O1** prints a picture in passes on top of each other, colour, white and varnish, and one design onto every blank that the scan of its board finds.
- **Together.** The X1 or the C1 cuts out what the O1 printed, by alignment marks. A bar above the canvas leads through the steps of each device.

More: [The tools of the C1](xtool-devices.md#the-tools-of-the-c1), [prints on top of each other](xtool-devices.md#prints-on-top-of-each-other), [a project on several devices](xtool-devices.md#a-project-on-several-devices).

## Small production

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/quote.dark.png">
  <img src="images/screenshots/quote.png" alt="The sheet Quote for ten tool chests: material, laser and assembly of a piece, then costs, markup, VAT and the total, for one and for ten." width="1280">
</picture>

- **Orders.** *Orders…* keeps who wants what by when, and which file really ran, with the values of each layer. *Do It Again* opens exactly that file, or says what has changed since ([Orders](orders.md)).
- **How it came out.** *Too light*, *good* or *burnt edges*: a click after the laser suggests the values for the next time by plain rules, and the material remembers what is proven ([Results](results.md)).
- **Series.** A copy for each name of a list or each row of a table, the name fitted into the design.
- **Names drawn into a design.** Where the name is part of the outline, as in a cake topper, the picture model draws each name of a list in the same hand. You read them side by side before they go onto the plates ([many names in a design](pictures.md#many-names-in-a-design)).
- **A list on plates.** *Lay Out a List on Plates* takes a CSV with a quantity for each row, lays the copies out on as many plates as they need, says the laser time and the price, and saves one file for xTool Studio for each plate.
- **Nesting** packs the parts by their real outlines, turned by the degree where they may, and keeps the largest rest of the sheet for the next job. You watch it try each layout.
- **Plates** lie in rows on the canvas, each with its number and a name of your own, such as *Oak*. The bar of the plates says what lies on each and how long it takes.
- **Larger than the bed.** A sign of 110 cm splits into numbered pieces that join by knobs or dovetails, their seams beside the letters, and the engraving goes on across them.
- **[A preview to approve](3d.md#a-page-for-the-customer-to-approve).** *Preview to Approve…* makes a page for your customer before you produce: the product picture, every name spelled out to check, the size, the material and a line to sign, as a PDF or a picture for a messenger.
- **Quotes.** *Quote…* reckons what to charge for one piece and for the count you type, from your own rates, as a PDF.

More: [Several plates](xtool-devices.md#several-plates), [a part larger than the machine](xtool-devices.md#a-part-larger-than-the-machine), [a quote for a job](xtool-devices.md#a-quote-for-a-job).

## Pictures that engrave well

- **Raster engraving** at the lines per mm of the machine, with Floyd–Steinberg, Jarvis–Judice–Ninke, Stucki and others. See every method side by side before you choose.
- **On your computer:** the background made clear, the subject of a photo cut out by ISNet, one object of several cut out by a right click with SAM, a photo drawn as clean lines by Informative Drawings, and the text of a sign read by Tesseract and written in its place. Each takes what the other made.
- **For the laser:** pictures made into vectors with one click in the chat, their circles and straight edges exact, depth maps for relief engraving, and pictures cut into layers to stack.
- **New pictures** by ChatGPT through Codex, by the OpenAI API or Nano Banana of Google with a key of your own, or through OpenRouter with a sign-in. Each job shows its price, within a budget of the month. They come in a style for the laser, and you change them only where you mark them.
- **Files.** PDF and Illustrator files come in as vectors. Stickers get a cut contour and registration marks for the C1.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/compare.dark.png">
  <img src="images/screenshots/compare.png" alt="One photo of mountains engraved on birch in eight raster methods side by side, from grey to halftone." width="828">
</picture>

More: [Pictures](pictures.md).

## Your devices in your network

- **The X1.** A photo of the bed lies under the drawing in millimetres, with each piece of material and each clamp on it found, and the live video of its cameras plays under the design.
- **The C1 and the O1.** The last scan of the mat or the board, or a new one that you start and confirm, lies under the drawing the same way.
- **Cut around print** draws a cut line round each printed shape where it lies.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/live.dark.png">
  <img src="images/screenshots/live.png" alt="The live video of the X1 under the drawing: six wheels laid onto a rest of plywood with four holes, on the honeycomb." width="1280">
</picture>

So you place the design on the material itself. Promptline never starts a job: the machine stays with xTool Studio.

More: [xTool devices](xtool-devices.md).

## On your phone

Promptline Lite puts the chat, the canvas and the live video of the X1 into the browser of your phone, in your home network, paired by a QR code, and onto its home screen as an app. Write to the agent from the sofa, with photos from the camera, keep or discard its steps, and hear when it is done.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/phone.dark.png">
  <img src="images/screenshots/phone.png" alt="Three pages of Promptline on a phone: the chat, the lid of a chest as lasered, and the chest in 3D." width="1200">
</picture>

There is nothing to install from a store and nothing in the cloud.

More: [Promptline on your phone](phone.md).

## A library at hand

- **The + menu** adds QR codes, DataMatrix and barcodes, material tests and kerf tests, and the free icons of Lucide, found by a word in English or German, such as *Herz*.
- **Templates.** Your own designs, such as a door sign, stay there and come back into any drawing with their fields filled in: the name for `{Name}`, the width for a parameter, or [another name in the lettering of a sign](pictures.md#another-name-in-a-design), drawn in its own look instead of a font.
- **Your blanks.** Tumblers, glasses, crystals, slates and acrylic lights that you buy: measured once, then taken with a click, with the machine, the material, the price and the area that takes print.
- **Your stock.** The sheets, the blanks and the offcuts that you have, with where they lie and what to buy again. *Does it fit an offcut?* finds the smallest offcut that takes all parts and lays them onto it, and a job that is made is booked out with a click, its rest back on the shelf.
- **Stamps and inlays.** A right click on a shape makes a rubber stamp of it, or an inlay whose insert fits its pocket.
- **Drawings of others.** An SVG or a DXF comes in ready for the laser: red lines are cut, blue and dashed ones scored, filled areas engraved, or as the names of its layers say, and a card shows what Promptline chose, to change it.
- **The same on every computer.** Materials, templates, recipes and prices stay the same on all of your computers through [a folder of your Nextcloud, OneDrive or iCloud](library.md), without an account at Promptline.
- **Every command by its name.** Ctrl+K, or ⌘K on a Mac, finds each of them in English or German.

More: [Your blanks](editor.md#your-blanks), [your stock](editor.md#your-stock) and [working by hand](editor.md).

## Your other agents too

Promptline runs an MCP server: Claude Code in a terminal, Claude Desktop or Cursor use the same tools as the chat, each with a token of its own that you allow and take back.

More: [Agents over MCP](mcp.md).

## Large projects

A project with thousands of parts and dozens of pictures opens in a second or two, builds up on the canvas while you already work with it, and stays quick. A check in the CI keeps it so.

More: [Performance](performance.md).
