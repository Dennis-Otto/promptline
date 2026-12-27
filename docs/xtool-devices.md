---
description: "How Promptline reaches the X1, the O1 and the C1 of xTool: what it asks each one for, what moves, and what has been tested."
---

# The xTool devices

Promptline complements xTool Studio: jobs stay there, as [decision 0031](decisions/0031-promptline-complements-xtool-studio.md) says. From the devices themselves, Promptline takes only what helps to place a design on the material: a picture of the bed and, on the X1, the height of the material. It reaches each device in its own network, after the user pairs it by the button on the device.

This page is long. What are you looking for?

- **Start:** [pair a device](#the-sheet-xtool-devices), [find the values of a material and your kerf](#material-tests)
- **Lay it out:** [several plates and both sides](#several-plates), [a part larger than the machine](#a-part-larger-than-the-machine), [O1, X1 and C1 in one project](#a-project-on-several-devices), [what to charge for it](#a-quote-for-a-job)
- **X1:** [photo, height and modules](#x1), [live video](#live-video), [inside a crystal](#inside-a-crystal), [round a cup](#round-a-cup-on-the-x1)
- **O1:** [the board and the ink](#o1), [prints on top of each other](#prints-on-top-of-each-other), [a series on loose blanks](#series-on-the-board), [round a cup](#round-a-cup)
- **C1:** [its scan](#c1), [stickers](#sticker-sheets), [vinyl](#vinyl-in-colours), [cards and boxes](#folding-boxes-cards-and-envelopes), [papercraft](#papercraft-from-3d), [iron-on](#iron-on-templates), [its tools](#the-tools-of-the-c1)
- **Try what is new:** [a test of each device, step by step](#a-checklist-for-the-first-tests)

## What each device gives

### From the X1

- **Picture of the bed:** a photo of the overview camera in the lid or the close camera at the head, made straight onto the artboard in mm.
- **Height:** the red dot measures where you click on the picture, at one point or up to nine.
- **What moves:** the measurement and the detail photo move the head, the measurement also the bed where the material lies low, each after a window of Promptline asks.
- **Tested:** the photos on an X1; the red dot and the detail photo not yet.

### From the C1

- **Picture of the mat:** a scan of its line scanner, made straight in mm by the calibration that the C1 keeps: the last one, or a new one by *Start scan*. It measures no height.
- **What moves:** only *Start scan*, after a window of Promptline asks: the C1 pulls the loaded mat through.
- **Tested:** the pairing and the last scan on a C1, within 0.3 mm of xTool Studio; *Start scan* not yet.

### From the O1

- **Picture of the board:** the board seen by its scanner, 10 pixels per mm: the last scan that xTool Studio keeps, or a new one by *Start scan*, stitched as Studio does. For its own scan, it measures how high the board stands.
- **What moves:** only *Start scan*, after a window of Promptline asks: the head goes home, measures and runs the scanner over the board; nothing prints.
- **Tested:** the board from Studio's scan on an O1; *Start scan* not yet.

## Several plates

Where the parts don't fit onto one sheet of material, the drawing takes several plates: sheets of the size of the artboard on the canvas in rows of three, each with the grid of the artboard, the first the artboard itself, the second and third to its right, the fourth under the first, and so on. Between them lies a tenth of the plate's width beside and a fifth of its height under, at least 20 and 40 mm, so that many plates still show large and each name has room over its plate. Each plate is a job of its own. Where the artboard gets another size or machine, every plate moves with what lies on it, and *Fit to content* takes the largest plate.

- **Nesting.** *Nest* in the inspector, and `nest_objects` in the chat, lay what doesn't fit onto the first plate onto the next, and on, with as many new plates as they take, each clear of what lies on it already, helpers and reserved areas included. The material that the camera found belongs to the plate that its photo lies under; the other plates are fresh sheets, which take the parts that are too large for that material; so does a later plate on a machine with a larger working area those too large for the first. A plate of two sides takes no part and keeps those that it has, as its back is engraved onto them there. The parts lie as tightly as their shapes let them: with *Turn parts* by the degree, so that a rectangle drawn askew lies flat; L shapes lock into each other, and small parts lie in the holes that the laser cuts out of large ones, the gap kept all round.

  What lies on a part goes with it, in a group or not: a hole drawn inside a panel, the text engraved on a tag, the print of a sticker inside its cut contour or a little over it. So a kit from the web, one group of loose outlines, keeps its slots, and a sign its words. A shape in the *hole* of another is a part of its own, and so are shapes that touch or cross. To nest shapes apart that lie inside each other, move them off each other first.

  Each plate takes as much of the parts by area as it can, from all of them still to lay, whichever plate they lay on before: the large parts fill the first plates, and the small ones that they leave fill the gaps of the next, so that the last plate keeps as much material as it can. Plates at the end that the nesting emptied go; plates that were empty before stay. Of the layouts that take the fewest plates, nesting keeps the one that leaves the largest free rectangle on the last plate, the rest for the next job, and the same parts always give the same layout.
- **What stays together.** A group moves as one, with all that is in it, and what lies on a part goes with it, such as its engraving. A group that is all you nest comes apart into the pieces that are cut out, as a kit from the web does. A material test, a jig, a folding box, vinyl with its weeding lines, or a drawing that is only engraved never comes apart. For a whole sheet of loose pieces, such as a test of your own onto an offcut, ask the chat to nest it *as one* (`together`). A group with something locked in it stays where it is.
- **Watching it.** Nesting runs beside the app, which stays responsive however many parts it lays. The canvas, and the phone, show each layout as it is tried, and the bar above the canvas says how far it is, such as *12 of 40 ways · best rest 38 %*. Escape, or the × in the bar, ends it, and the parts stay where they were; the layout found is one step, which undo takes back.
- **The bar of the plates.** In the status bar, each plate says how many parts lie on it and how long the laser runs it; the time of the O1 and the C1 is in the price of the inspector. A click shows the plate; **+** adds an empty one, and **×** beside an empty plate takes it away, the plates after it moving up. An object belongs to the plate that the middle of its box lies on, so a drag moves it from one plate to another. The agent of the chat shows a plate as a click does, by its number or name (`show_plate`), before it works there, so you watch it: the view glides to the plate, and the phone follows.
- **The photo of the bed under any plate.** A photo of the bed, a detail photo, a measurement of the red dot and a scan of the C1 lie under the plate that the window shows, so the plates go to the laser in any order: show the plate, lay its material in the machine, photograph it. Choosing another plate, by its button, its name over the canvas, the arrow keys or *Next Plate*, lays the photo or the scan under it at once, as one step that undo takes back, as the live video follows it by itself.

  What the camera found goes with the photo, its zone, pieces, holders and heights, and so do the check of what lies off the material, nesting into the zone, *Place on material*, which lays the design of the plate shown, and *Open in xTool Studio*, which takes the photo with its plate only. The live video lies under the plate shown too. Where the photo lies under another plate, the sheet of the laser says so, and **Move It Under Plate N** lays it, with what it found, under the plate shown; the chat's `set_bed_photo` takes a plate as well. Places on the photo stay those of the laser on its plate.
- **Hide or remove the photo.** Two toggles in the status bar, beside those of the grid, show and hide the photo or the scan, and the material detection: the outline of the zone where the material lies and those of the holders. Each works by itself, as the grid's does, the settings keep them, and they show only while the drawing has a photo or something found on one. Hidden, they change nothing in the drawing, the export or the job; a photo or a scan taken new shows itself again.

  **Remove the Photo/Scan**, in the menu of a right click on the canvas, in the sheet of the laser or in the search of the commands, takes the photo or the scan out of the drawing with all that was found on it, as one step that undo takes back; the heights that the red dot measured stay. The chat does both with `set_bed_photo`, and the phone follows the toggle of the photo.
- **Names of the plates.** A double click on a plate in the bar, or on its name over the canvas, gives it a name besides its number, such as *Oak* or *for Anna*: Enter keeps it, Escape keeps the old one, and an empty name takes it away. A single click on the name over the canvas makes the plate the active one, as its button in the bar does, while the view stays. The bar and the tag over the plate say *Plate 2 · Oak*, the tag whole, in lines as wide as the plate where it is long, the phone too, and the agent names plates when you ask it, or where they differ in what they are for, with `name_plate`. A name stays with its plate as nesting fills and empties the plates, and goes with a plate that you remove.
- **A project of xTool Studio of several canvases.** Opened, imported or sent in the chat, each canvas of the project, a tab of xTool Studio, comes onto a plate of its own, in the order of the tabs and with its name, such as *Plate 2 · Lid*; a canvas without objects takes no plate. Imported into a drawing, the first canvas comes onto the first plate and each further one onto a new plate after the last.
- **One after the other.** *Open in xTool Studio* opens the plate shown, alone, at the place of the artboard. The sheet *xTool devices* says *Plate 2 of 3* with what lies on it; *Next Plate* opens the next one, once the laser has made this one.
- **Never without power and speed.** Where a layer that the laser runs has neither, as no material is chosen, Promptline names the layers and asks before it opens or saves the project: xTool Studio would start there with 1 % at 20 mm/s, which hardly marks anything. Choose the material above the layers, which sets both. *Open All the Same* goes on for a job whose values you set in xTool Studio yourself, and asks no more for these layers in this drawing until Promptline closes. The agent goes on without values only where you told it so.
- **Curves stay curves.** Circles, arcs and curves go to xTool Studio as such, not as hundreds of short lines, so the project of a traced lettering stays a small file. An outline with holding tabs keeps its curves too, between its gaps.
- **The files.** *File › Save xTool Files…* saves a file for each plate that holds something, *Name – plate 2 of 3.xs*, or *Name – plate 2 of 3 – Oak.xs* for a plate with a name, in a folder that you choose. *Open in xTool Studio* names its file so too and saves it beside the project, where the 3D model of SolidCraft goes as well; a project without a file asks first where to save it.

  The same design opened again opens its file again, as xTool Studio or you left it, and xTool Studio shows its tab. xTool Studio only brings the tab of a file that it has open to the front, as it was, and never reads the file again, so a changed design goes into a new file, *Name (2).xs*, then *Name (3).xs*, which opens in a new tab beside the one of the state before: the chat says so, and you may close the old tab.

  The files before stay as they are, as their tabs may still show them, and so does a file of the name that was there already. *Lay Out a List on Plates* can put its plates into the drawing too: *Put on the Plates*, in place of the design, which undo takes back.
- **The check.** Each object is checked on its own plate, so a part on the third plate isn't *beyond the artboard*; one that lies across the space between two plates is.
- **Variants.** The drafts B and C of variants lie where the second and third plates would, so a drawing has either variants or several plates: start the variants on one plate, and keep one before nesting onto more.
- **A plate on another machine.** Each plate is made on a machine, the X1, the C1, the O1 on its large board or the O1 on its small one, so that one project holds what the X1 cuts and what the O1 prints, such as a box of wood with a printed lid ([decision 0476](decisions/0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md)). The first plate is the artboard, whose machine every plate without one of its own follows. Show a plate after the first: with nothing selected, the inspector shows that plate with the machines it can be made on, its own pressed, and **Like Plate 1** where it has one of its own. Choosing a device in the sheet *xTool devices* sets up the plate shown the same way, the first plate the whole drawing.

  The plate takes the working area of its machine: the canvas draws it so, and its check, the processes its machine offers, the nesting, the file for xTool Studio and *Open in xTool Studio* go by it. Each plate lies in a place as large as the largest plate, so the rows stay; where a machine makes that place larger or smaller, every plate moves with what lies on it, as one step that undo takes back. The bar of the plates names the machine of each plate where they differ, and a photo of the bed from another device goes from under the plate. The chat does the same with `set_plate_machine`, and `list_plates` says the machine and the size of each plate.
- **Both sides of a plate.** **Engrave Both Sides** in the inspector of a plate, and `set_plate_back` in the chat, put an empty plate for the back right after it, on the same machine, which the window then shows ([decision 0476](decisions/0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md)). The back's plate shows the front turned over in blue: the blank, the line that it turns over about, and the outlines of the front's parts, as the back lies in the laser once turned, so draw the back's engravings onto those outlines.

  The blank is the box of what the front makes with 5 mm round it, kept on the plate, unless the chat gives one. **Turn Sideways** turns it about its upright middle line, left becoming right, and **Turn Upside Down** about its level one. The two plates are two jobs in order, *front* and *back* in the bar, over the plates and in the names of the files:
  - The front's job engraves and scores the front, but cuts none of its parts. With **Jig** it cuts the blank out of the sheet last; leave the sheet where it lies, take the blank out, turn it over and lay it back into its hole. With **Frame** it scores four corners round the blank onto what it lies on, and the blank goes back into them turned over; the C1, whose blade cuts no blank to hold, always takes a frame.
  - The back's job engraves the back and cuts the front's parts, turned over too, as they come out only once both sides are done.
  - The check warns of an engraving of the back that lies off the blank. Nesting leaves the two plates as they are. **One Side Only** makes the plate one of one side again, its back's plate going where it is empty. The O1, which turns nothing over, has no button for it, and the chat's tool refuses it there.
  - An assembly guide of the chat starts with a step for each blank to turn over, with a picture of the front and the back and a tip to tape the sheet down, in the guide's language.

The project file keeps how many plates the drawing takes, their names, their own machines and their backs; a project of before opens with one machine for every plate. A project whose plates lay side by side in one row, from Promptline 1.16 and before, opens with them in rows, each part moved with its plate; Promptline 1.16 doesn't open a project saved since.

## A part larger than the machine

A sign of 110 cm doesn't fit the 61 cm of the X1, however you turn it. Promptline says so as soon as such a part is drawn: in a note on the canvas, in the check, in the inspector, and in the chat after an answer. *Split into Pieces…* cuts it into as few pieces as the bed takes, which go together like a jigsaw puzzle and lie flush:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/split.dark.png">
  <img src="images/screenshots/split.png" alt="The sheet Split into Pieces over a garden sign of 1100 mm: the sign in two tinted pieces with a seam between two letters and its round knobs beside them, and below it the joint and the largest piece." width="1280">
</picture>

- **Where the seam runs.** Beside letters, holes, slits and small engravings where a line there does as well, straight through the material, and never along an edge, where it would leave a sliver. Drag a seam to where you want it, or focus it and press the arrow keys, ten times as far with Shift. It stays within the range in which every piece fits the bed.
- **The joint.** *Round knobs*, the start from 1 mm of material on, and *dovetails* hold without glue. The knobs have no sharp corner where plywood tears or acrylic cracks. *Fingers*, from 3 mm on, are a comb to glue, and a *straight* seam is for paper, foil and whatever gets a strip across the back. Tabs are as large as the material and the seam allow. Where there is no room for one, the sheet says which seam to glue.
- **The fit.** Each edge of a seam lies half a kerf beyond it, so that the pieces sit tight, as the fingers of a box do. The kerf is that of your material on the laser module that cuts it, and you can change it. [A kerf test](#material-tests) tells it. Where the layer has a kerf, the export makes up for it, and the seams don't as well.
- **The largest piece** is what the bed takes less a margin of 3 mm. Type a smaller one to send the pieces by post.
- **What goes along.** Engravings, scores, prints and pictures that cross a seam go on across it. Holes, layers, processes, the values of the laser and tabs stay as they are. What no seam passes stays the object that it was, so a text stays a text.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/split-pieces.dark.png">
  <img src="images/screenshots/split-pieces.png" alt="The garden sign in two pieces on two plates, joined by round knobs, and the answer of the chat that names them and says where the seam runs." width="1280">
</picture>

Each piece is a group with a number, such as *Garden sign 1/2*, counted as you read the part: from the left, then down. The list of the parts and the [assembly guide](3d.md#assembly-guides) name them so. The pieces lie on the plate of the part and on new plates after it. In a design put together in 3D, they take the place of the part. The other parts of a kit that came as one path stay where they are, on the plate and in 3D. All of it is one step, which undo takes back.

A part that can't be split sensibly stays whole, and the sheet says why: its outline is open or crosses itself, it reaches over another plate whose parts would pass for its holes, it has an engraving on its back, or nowhere is there enough material to hold a seam. One that only lies at an angle, and fits once it is turned, says by how much.

The chat does it with `split_part`: *Split the sign so that it fits my laser, with dovetails, and not through the logo*.

## The sheet *xTool devices*

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/devices.dark.png">
  <img src="images/screenshots/devices.png" alt="The sheet xTool devices with the X1, the C1 and the O1, all paired, and what the X1 does: photo, live video, height and camera." width="1280">
</picture>

The button in the title bar names the device that the drawing is set up for, *xTool X1* for instance; it opens a list of the X1, the C1 and the O1, as *File › xTool Devices…* does. Each row shows the working area of the device and its IP address, or that it isn't paired; a check marks the device that the drawing is set up for.

- **Switching.** A click on a device uses it: the artboard takes the working area of that device, 615 × 320 mm for the X1 unless the drawing is round a cup or inside a crystal on it already, the 304.8 mm mat of the C1, or the large board of the O1 unless the drawing is on one of its boards or round a cup already, and a picture of the bed from another device goes. This is one step, which undo takes back ([decision 0247](decisions/0247-the-device-chosen-in-the-sheet-sets-the-artboard.md)).
- **Pairing.** *Pair a device* searches the network for all three kinds at once, the X1 and the O1 by their broadcast and the C1 by mDNS, and lists what answers. An IP address can be typed in as well: Promptline asks a C1 and an O1 there first, then takes it for an X1. The device then waits for its button, and once paired, the drawing uses it. The pairing stays, its key encrypted by the keychain of the system; on a Linux without a keyring, Promptline writes no key to a file, and the device asks for its button again after the next start. Where a paired device no longer answers at its address, as after the router gave it another, Promptline looks for it once by its serial number and goes on at the new address without the button: its certificate says that it is the same device.
- **Removing.** The bin in a row forgets the pairing and the key it keeps; to link the device again, pair it again.
- **The material.** Under the device, the sheet shows the drawing's material in the same menu as the layers panel, and the thickness beside it. Choosing one there makes it the drawing's, with the values of its layers, as one step that undo takes back; both menus always show the same material, and the thickness follows it.
- **What the device does.** A short list of buttons, in the order they are used: on the X1 *Take photo*, *Photo with Height*, *Place on Material*, *Measure Height* with *Several Points*, *Detail Photo (Close Camera)*, where the drawing has alignment marks *Align to marks*, under a photo of the X1 *Cut around print*, and *Align the camera* with *Add test cross*; on the C1 *Start scan*, *Fetch last scan*, *Cut around print*, where the drawing has alignment marks *Align to marks*, and, under a scan, *Find free area*; on the O1 *Start scan*, *Fetch last scan*, *Place on blanks*, *Print onto cut parts*, *Make a jig*, *Print into the jig*, *Cut around print* and, once paired, *Take the board in the O1*.

  Each says what it does in its tooltip, and its *?* opens the explanation below it. What hasn't run on a real device yet has a small *Experimental* tag, which goes once you [tested it on yours](#a-checklist-for-the-first-tests).
- **Testing.** *Test My Devices…* under the list leads you through a test of everything that is marked, [step by step](#a-checklist-for-the-first-tests).
- **While it runs.** A photo or a scan takes from seconds up to some minutes. The project that it is for stays open meanwhile, and the bar above the canvas says so where you choose another tab; you may look at another plate, as the photo or the scan lies under the plate that you started it for. Where you close Promptline while the head of an X1 or an O1 moves, it asks, and closes once the device has brought its head home, and the X1 its bed down.

## A project on several devices

Some projects go through more than one device: the O1 prints a picture on card, and the X1 or the C1 then cuts it out. Promptline makes such a project step by step, each step a job of one device ([decision 0503](decisions/0503-a-project-on-several-devices-goes-step-by-step.md)).

- **Each layer goes to its device.** You draw the print and its cut on one plate. Promptline sends each object to the device that makes its process:
  - On a plate of the O1, what it prints (*Print*, or an engraving) stays on the O1. What is cut or scored goes to the plate's cutter, the X1 unless you choose the C1.
  - On a plate of the X1, a layer of *Print & cut* is printed on the O1 first, and the X1 cuts its outline after.
  - The C1 prints with its own ink, so a plate of the C1 stays on the C1. Both sides of a plate stay on its machine.
- **The bar of the steps.** Where a drawing takes two or more devices, a bar above the canvas shows its steps in order, such as *1 · O1 prints → 2 · X1 cuts*. Each step has:
  - a box to tick once the device made it;
  - its own button that opens only that step in xTool Studio;
  - its state: *open*, *opened in xTool* or *done*.

  The bar names the device that comes next. On a plate of the O1, the cut step chooses its device, X1 or C1; a step of the C1 chooses its mat. The button in the title bar names the devices, such as *O1 → X1*. Its *Open in xTool Studio* opens the next step of the plate shown, and the sheet *xTool devices* opens on that step's device.
- **One step alone.** A step opens with its own objects only, on the working area of its device, in a file named after the plate and the step, such as *Box – 2 · X1 cuts.xs*. After a print, a *Print & cut* becomes the cut of its outline, moved by the offset kept for the two devices. Opening a step marks it *opened*; the same step opens its file again.
- **In order.** The X1 cuts out what the O1 printed only once it is printed. A step opened before the step that its material goes through first asks first, and *Cancel* is the default. The check warns of a step opened or done too early. The chat agent can't open it either, unless you said in so many words that it goes all the same.
- **The checks across devices**, as xTool Studio checks its combinations of devices:
  - a print of the O1 higher than 2.5 mm before a laser cuts it is a warning, as the laser head may touch it;
  - a print higher than 3 mm before the C1 cuts it is an error;
  - material thicker than 3 mm on the C1's adhesive 12-inch mat, or 2 mm on its electrostatic mat, is an error;
  - so is material higher than the O1's 216 mm.

  Each finding names its step, and you may let it stand.
- **Time and cost.** With nothing selected, the price in the inspector gives the time of each device and the ink of the O1 per piece. *Lay Out a List on Plates* gives the time of each device for all plates.
  - A laser's time is its job time.
  - The O1's time is its sweeps over the print, at the speed and run-up of xTool Studio.
  - Its ink is the area that colour and white cover, priced by the bottle as xTool Studio prices it. The settings keep the price of each bottle under *Prices*: colour, white, flexible white and varnish.
  - The C1's time is the lines of each layer at the speed of its tool and as often as it runs, as the job says them, or xTool Studio's 50 mm/s for the fine-point blade, and its moves between them. What its ink prints isn't in it, as only xTool Studio knows that time.

  The time and ink of the O1 are a model fitted to what xTool Studio estimated for a print in its logs, not yet compared on the O1 itself.

### The offset between two devices

A print of the O1 lies a little off in the X1 or the C1 however carefully you lay it in. Measure the offset once, and Promptline moves the jobs of the second device by it. *Measure the Offset between Devices…* is in the search of the commands, in the sheet of the O1, and on the bar of the steps as *Measure the offset O1 → X1*. It opens a sheet with three steps:

1. **Print.** *Open the Print in xTool Studio* opens what the O1 prints on paper or card, on its large board: two scales of 29 numbered line groups, in X and in Y, and three crosses.
2. **Lines.** Lay the print into the X1 or the C1 as you will lay your prints. *Open the Lines of the X1 in xTool Studio* opens a line beside each printed one, each group at an offset of its own from −2 to +2 mm, and a cross on each printed cross. The X1 scores them, and the C1 kiss cuts them into the top layer.
3. **Read.** Enter the number of the line group with the greatest overlap, in X and in Y, as xTool Studio's calibration of the C1 asks. *Keep* keeps the offset for the pair.

A second test starts from the offset kept, which its file names, so it measures what is left and makes it finer. Where a group at the end matched, the offset may be larger still: make the test again. The bar of the steps shows the offset kept, and *Forget* forgets it. Promptline starts no job and contacts no device: each part only opens in xTool Studio. The chat does the same with `measure_device_offset`.

## A quote for a job

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/price.dark.png">
  <img src="images/screenshots/price.png" alt="The inspector with nothing selected: the artboard of the X1, the length of the paths, the time of the job and the price for a quantity." width="1280">
</picture>

The inspector shows a quick price as you draw. A quote goes further.

*Quote…*, in the search of the commands (Ctrl+K, or ⌘K on a Mac), reckons what a design costs to make and what to charge for it, for one piece and for the count you type. The chat does the same when asked what a design costs or what to charge for it, with `quote_price`. The quick price of the inspector stays as it was, with its own rates under *Prices*.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/quote.dark.png">
  <img src="images/screenshots/quote.png" alt="The sheet Quote for ten tool chests: material, laser and assembly of a piece, then costs, markup, VAT and the total, for one and for ten." width="1280">
</picture>

- **Per plate and machine.** Each plate with the material it takes, and the time and cost of each device that works on it: the laser time of the X1, the time and ink of the O1, the blade of the C1.
- **The material.** A material of the library has a price per sheet with its size, per m² or per piece, in its details or with `update_material`. A plate takes the rectangle around its parts with 5 mm all round for the cut edge. By the sheet, that is its share of a sheet, never more than a whole one where the parts fit on one, either way round; by the m², that area; by the piece, one blank for each outline traced from a blank or found by the scan of the O1's board under the plate, else one. A drawing for [one of your blanks](editor.md#your-blanks) takes the blank by its own price, and one laid onto a sheet or an offcut of [your stock](editor.md#your-stock) what that cost. A plate engraved on both sides takes its material once, as the back is the same piece turned over, and the time of both sides. A plate whose parts are of [another thickness](3d.md#parts-of-several-thicknesses) is reckoned at the price of the drawing's material as well, and the quote says so under it.
- **Assembly.** The minutes of a piece come from the time of the newest assembly guide of the chat, the upper end of a range such as *30–45 min* or *30 min to 1 h*, unless you type them; *1:30 h*, *1 h 30* and *1½ h* are read as well.
- **The totals.** The costs of a piece, the extra work once per order, the markup on all of it as a share of the costs, the net price, the VAT and the total, for one piece and for the count, with the price of each. Money is reckoned in cents, each line rounded half up.
- **Your figures, under *Quote* in the settings:** the machine rate and the labour rate per hour, the extra minutes per order for setup, sanding and packing, the markup on the costs, such as 30 for 30 %, the VAT (0 for a small business, else such as 19) and the currency, EUR unless you choose another. None of them has a figure of its own until you give it, and the quote names each figure that it still needs, such as a material without a price, instead of making one up.
- **As a PDF.** *Save as PDF…* saves the quote on A4 where you choose, sober in black and grey, with the design, the date and the count. The chat offers it as a file with `quote_price` and `pdf`, in English or German. The name and the logo of your workshop, under *Workshop* in the settings, stand at its top where you gave them, as on [the preview that a customer approves](3d.md#a-page-for-the-customer-to-approve).

## X1

The X1 speaks over WebSockets on port 28900 with a certificate of xTool's, which Promptline checks against xTool's root and pins at the pairing ([decision 0217](decisions/0217-promptline-links-to-the-x1-for-its-camera-only.md)). The sheet of the laser takes a photo with the fill light on, finds the material and the zone where objects belong, and aligns the camera with a test cross. Before the photo the camera measures the light that went on, as long as xTool Studio lets it: 3 s when the light goes on in the dark, 2 s when it gets brighter. A photo that still comes out more than 3 % blown to white is taken again, a second later, up to three times, and the least bright of them is kept.

- **The test cross.** The camera is aligned by the crosses that lie to each other as the test has them, within 3 mm: what the photo shows elsewhere, such as the lines of the honeycomb beside a small card, doesn't count. The sheet says how many crosses it took and how far they still lie from where they belong. Where no more than half of those that it finds agree, the alignment stays as it was.

- **Laser modules.** The settings choose the module of the X1 that cuts, that scores and that engraves, such as the diode of 20 W for engraving and the CO2 of 55 W for cutting, and the chat does with `set_laser_modules`. The open drawing takes a module at once, as one step, with the values of its material for it: for the diode, Promptline knows those of xTool's own project of the X1 for plywood of 3 mm (an area at 55 % and 550 mm/s, a line at 70 % and 120 mm/s, a cut at full power and 20 mm/s three times); a layer whose material has none keeps its values, which a test grid checks.

  Where xTool Studio recommends no values of a material's kind for a module, the layers panel says so in the menu of the modules, such as *Fiber 30 W (not for this material in xTool Studio)*, and `set_laser_modules` names those layers as `unsuited`: the X1's own extension of xTool Studio leaves out plywood and hardwood for the fiber and the MOPA, and acrylic for the diode, the fiber and the MOPA. xTool keeps its values for the other modules behind its login, and no source that Promptline may read gives them for the diode, the fiber or the MOPA on poplar of 4 or 6 mm, birch plywood of 6 mm, slate or anodised aluminium, so Promptline has none of them rather than guessing; a material test finds them.

  On the X1 each layer has a menu of the modules in the layers panel, for a module of its own. *Open in xTool Studio* names the module of each object, as xTool Studio's own projects do (`"laser": "20@blue"`), and a project of xTool Studio brings its modules in.
- **What each module engraves by.** Below the module, each layer on the X1 shows the values that xTool Studio's own panel shows for its process on that module. They go to xTool Studio as they are, and come back from its projects.
  - *Areas and text:* power, speed and lines per cm on every module, and on every module but the CO2 the *beam*: *swinging* for small patterns, *straight down* for large areas.
  - *Pictures on the diode, the fiber, the UV and the MOPA:* power, *dot duration* in µs and *DPI* instead of a speed, where the galvo swings. A picture on the diode with the beam straight down goes by speed and lines per cm, as on the CO2.
  - Promptline's birch and poplar plywood of 3 mm engrave areas on the diode with 140 lines per cm, and pictures with the beam straight down and the same values.
- **Shapes on a layer that engraves in raster** go to xTool Studio as pictures, as it gives a path one depth and engraves only pictures in shades: each colour as dark as it is drawn, gradients and lines among them, at 20 pixels per mm, a large one at 12. Shapes whose boxes overlap share one picture, named after the lowest, such as *Day +2*, so that a light shape still covers the dark one below it; those apart get one each, so that the laser skips the space between them. On a layer that engraves areas, shapes stay paths, and each burns with the full power of the layer.
- **Nothing to process.** An object or a layer whose process is *—* goes to xTool Studio switched off for processing, as its own switch of an object does: it shows, and stays out of the job until you switch it on. So does what the machine makes nothing of, such as a picture on a layer that cuts or scores, or what the X1 would have to print.

After a photo, the largest piece of material suggests its preset, such as *Looks like poplar plywood · Use*.

- **How.** Its mean hue, chroma and lightness and its texture, how much its grey changes half a millimetre on, lie nearest the look of light wood (poplar or birch), walnut, MDF, cardboard, card, white or black acrylic, leather or slate, or of an example photo that you keep of a material.
- **Your materials.** *Materials…* in the File menu, and *Edit Materials…* at the end of every material menu, open the library: Promptline's materials and your own, each with its thickness, kerf, the values of each process and its presets. *Kerf of each laser module* unfolds a field for each module of the X1, whose spots burn away different widths: an empty one takes the kerf above it, and 0 makes up for none. Add and delete materials there, and *Restore Defaults* brings Promptline's back as they came, your own staying. One of Promptline's that you deleted stands under the list, at *Deleted from Promptline's*, and a click there brings that one back alone, with everything else as you set it; `restore_materials` with `ids` does it in the chat. Under *Example Photos*, *From Bed Photo* keeps how the material looks in the selection, else in the zone found, else on the whole photo; *From Picture…* takes the middle of a PNG, JPEG or WebP. From then on a piece that looks like an example photo suggests that material, before one of Promptline's that looks alike.
- **Presets.** Once a material is chosen, each layer has a menu of presets under its name: *Standard*, the values of the material, and yours, such as *Dark* and *Light*. *Save as Preset…* keeps the power, speed and passes of the layer under a name, and of an engraving its lines per cm, its DPI, its µs per dot and its beam, for every layer of its process that runs on the same module of the X1, as a cut of the diode at full power would burn with the CO₂; choosing one sets them as one step that undo takes back. Values changed by hand show *Custom values*. A layer that comes later, such as that of a puzzle, a jig or a folding, takes the values and the kerf of the material too, where it brings none of its own. A project names its material, so on a computer whose library lacks it, it opens with its values, and the menu says the material by its name.
- **Use.** The button makes the material the drawing's and sets the laser of each layer for it, as one step, as the material menu does; the thickness stays, as does the height that the photo lies at.
- **A guess.** The sheet says *perhaps* where two looks lie close, and suggests nothing where none does; it never switches by itself. Walnut and leather, or white card and white acrylic, look alike, and clear acrylic isn't found at all: tell the agent where the sheet lies, or let the parts lie where you want them, as [the check](check-and-chat.md) takes them as lying on it. The looks are first guesses from the colours of the materials, not yet measured on photos of an X1.
- **The chat.** `capture_bed` tells the agent the same suggestion with its certainty, and the agent can look at the photo itself.

Nesting keeps the parts on the zone found, and the inspector says how many more of a selected part fit there beside what lies on it already, such as *7× more fit*; *Place* puts the copies there as one step. A worker of the window counts, so that a large part, such as a path that `combine_shapes` made of thousands of traced shapes, is selected at once and the count grows beside it. Parts of one shape, such as Christmas balls with a name each, also go in rows as a hand lays them, every one turned the same way, each row sunk into the gaps of the one above; where that fits more, nesting and the count take the rows.

A series can go onto the pieces found, such as wooden tags or slices of a branch laid out on the bed at random. In the sheet of *Series of Names…*, in the inspector or the menu of a right click on a design with a text, *On the pieces found* lays each name onto a piece of its own.

- **In reading order.** The lines go onto the pieces as a reader goes: rows from the top, each from the left.
- **In the middle of each piece.** Each copy sits in the middle of its piece, turned as the piece lies, a quarter more where its long side then runs along that of the piece, and upright on a round slice. It is smaller where the piece is smaller, 2 mm from its edge; never larger.
- **One step.** Undo takes it back. Names left over are said, and pieces left over stay empty; specks smaller than a square centimetre don't count as pieces.
- **After a photo.** The option is greyed out until a photo of the bed has found the material.

A photo of the bed finds every piece of material by itself, with its outline, and what holds it down.

- **Several pieces.** Two coasters on the bed are two pieces, also where they touch, and coarse material such as slate counts as well as smooth plywood. The pieces are numbered as a reader goes, rows from the top, each from the left, alike in the series, the chat and the canvas. The smallest piece is one of 4 cm², about 22 mm across.
- **Uneven light.** The fill light of the camera falls off across the bed, so that the far side of a large sheet can come out as dark as a burn at its near side. A burn and print are told from the wood by the light where they lie: the sheet stays one piece with its true edges, its zone has no holes where the wood is only in less light, and *Cut around print* follows the print, not the shade. On made-up photos this holds down to a third of the light at the far side.
- **Never the honeycomb in shadow.** Far from the fill light of the camera, at the far edges of the bed, the photo loses most of the light of the walls of the honeycomb, and the honeycomb there looks as dark and even as black acrylic. Where faint light lines run smoothly into darker cells all through a dark patch, it is the honeycomb and no piece; black acrylic, black slate with its grain and dark wood stay pieces. On a real photo of the X1, Promptline used to find five such dark pieces along the far edges of the bed; now it finds none, and the same pieces and holders as before. A dark sheet engraved all over in thin light lines looks the same, and is left out with it.
- **Never the frame.** The frame around the honeycomb and the edges of the honeycomb are never a piece: bands along the border of the photo, thin strips and small bits along it are left out.
- **How sure the photo is.** A shadow of the lid or of a clamp that lies across a board looks like an edge, so that Promptline finds two pieces where one lies. Along the edge of each piece, it looks at what lies on both sides: the honeycomb beside it, or a step of grey within a millimetre, is an edge; a slope over several, or a step that is as much darker in each colour, as a shadow is, is only a guess.

  The canvas draws the stretches that it guesses as dashed red lines, the sheet of the X1 says how many there are, and the agent hears which pieces they are of. Look at the bed there before you cut near them, or take the photo again without the shadow. A holder that is as bright as the camera can tell may be only a gleam of light on a shiny sheet, which the sheet and the agent say too. How much is enough was set on made-up photos, not yet measured on photos of a real X1.

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/unsure-edge.dark.png">
    <img src="images/screenshots/unsure-edge.png" alt="A photo of the X1's bed with one board, half of it in the shadow of the lid: the zone is drawn on each half, and the guessed edges between them are dashed in red." width="1140">
  </picture>

- **Holders.** Small things of another colour at the edge of a piece or on it, such as white clamps, weights or magnets, are holders, no material: the piece goes around them, and the canvas outlines them in orange. At the edge, a holder reaches over it onto the bed, out of the outline of the material around it, and is no long band; on a piece, it has the shape of a magnet, at most 40 mm across and about as wide as long, and is lighter than all around it. Inside a piece, only what is lighter than it is a holder; a darker mark there is a burn. A row of four or more light patches along a side of the photo is the frame of the bed in the light, no holder.
- **Print is no holder.** On a board printed all over, as by the O1, the print breaks the board into patches of colour: a stripe, a pale part of a model plane, the corner of a frame of print. They lie within the outline of the board and are no magnet, so they belong to the material, and *Keep holders free* reserves no area on them. On a real photo of such a board held by six clamps, Promptline used to find dozens of holders, the parts of the print among them; now it finds holders only at the clamps, at four of the six. A clamp that shows only a thin rim beside the board can be missed, so look at the orange outlines before the job.
- **Print and knots.** A mark of colour on a piece, such as print or a knot of the wood, belongs to the piece, as its grain does: parts placed over it lie on the material, and the check names none of them as off it. A mark that is grey or nearly black, as the honeycomb through a hole or a burn of an earlier job, stays outside the piece; so does black print, which looks like a burn.
- **Keep holders free.** The sheet says how many holders the photo found, with *Keep holders free*; a right click on the canvas has *Keep Holders Free* too. Each holder gets an [area kept free](check-and-chat.md#areas-kept-free), a rectangle turned with it and 2 mm larger, named *Holder* and its number, which the check and the nesting keep the parts off. One step: undo takes them all back. Promptline offers it and never does it by itself, so that the photo stays one step of its own.
- **No holder after all.** Tell the agent that a holder is none, such as the edge of the board: `set_material_zone` with `not_holders` takes it away, with the area kept free round it.
- **A zone set by hand stays.** Where you say where the material lies, as of clear acrylic, or correct the zone found, the next photo keeps it as long as the same material lies there. Other material on the bed gets the zone that the photo finds.
- **Outline as Path.** A right click on a piece of the photo has *Outline as Path*, which draws the edge of that piece as a path on the top layer, its holes in it, curved where the edge goes on smoothly; *All Outlines as Paths* draws every piece. The path is selected, to cut a coaster's shape again or to lay a design within it.
- **The chat.** `capture_bed` and `read_bed` list every piece and every holder with its number, box, area and outline; `reserve_area` with `holders` keeps them free, `outline_pieces` draws the outlines, and `set_material_zone` with `find` finds all again on the photo under the drawing.
- **Out to the edge.** A piece reaches out to its edge, a dark one of slate too: on made-up photos the outline of a round coaster lies within half a millimetre of its edge, where it used to lie up to 3 mm inside it; only sharp corners lose a millimetre or two.
- **Tested little** on photos of a real X1: the recognition was tuned on made-up photos of a honeycomb with boards, slate coasters, white clamps and the frame, and checked against one real photo of a printed board held by clamps.

The height comes from the red dot, as in xTool Studio: the height above the dot's zero, as xTool Studio shows it, such as 49.3 mm for 3 mm plywood on the honeycomb ([decision 0253](decisions/0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md), [decision 0306](decisions/0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md)). It depends on what lies under the material, so it isn't the thickness; the thickness field stays the material's, and names its preset.

- **One point.** *Measure Height*, then a click on the material in the picture, away from its edges; Escape or *Cancel* gives the click up.
- **Several points.** *Several Points*, then up to nine clicks, each marked as it comes, then *Measure* or Enter; at the ninth it measures by itself.
- **What moves.** A window of Promptline asks first, once for all the points ([decision 0306](decisions/0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md)). Then the bed goes down, the dot measures a block of the X1 precisely as its reference, and the head moves the dot to each point, looks, and measures precisely. Where the material lies far below the dot, the head goes home, the bed rises, and the dot measures again; the bed goes back down before the next point. At the end the head goes home. Where the connection drops while the bed stands raised, or the bed doesn't go down at the end, the sheet says so; nothing moves by itself, and the next measurement, which asks first, lowers the bed. Points the dot can't reach and an open lid are refused before anything moves. Promptline asks the X1 for its lid before each move: where you open it meanwhile, the head and the bed stay where they are, and the measurement ends.
- **What it gives.** The sheet shows the height, or for several points their mean and how far they spread. A photo of the overview camera taken before lies at that height at once, made straight again without a second shot; later photos lie at it too, until a new measurement or *Forget*.
- **In the history.** Each measurement is a step, *Measure the height*, as each photo is, *Photograph the bed*. The canvas leaves the heights off, where they would stand in the way of the drawing; a click on the step in the history shows where it measured, a mark with its height at each point, until the history goes to another step or its panel closes. *Forget* is a step too.
- **Not yet tested** on an X1; the protocol and the numbers follow xTool Studio's log of the user's X1, and the sheet says so.

*Photo with Height* does the photo and the measurement in one go, as xTool Studio's smart measurement.

- **Order.** The overview camera takes the photo, and Promptline finds the pieces of material on it. The same window asks; then the red dot measures where the laser will work: at the middle of the design on the plate shown, where that lies on a piece at least 5 mm from its edges, holes and burns; else at the middle of the largest piece, as on a board or a coaster; else, as in a frame, at the point deepest inside that piece; each only where the dot reaches. The same raw photo is made straight again for the height measured, and the photo, the zone and the height go into the document as one step, *Photograph the bed and measure its height*.
- **Nothing measured.** Where no piece is found, the user declines, or the dot fails, the photo stays, straight for the height measured last or else for the thickness of the field, and the sheet says why.
- **The chat.** Every photo of the overview camera that the chat takes, `capture_bed`, is a *Photo with Height*, after the same window, so a new photo always lies at the true height; `measure: false` takes the photo alone. `measure_height` measures at the points that the agent names.
- **The same material on the same bed.** A height that the chat or *Photo with Height* of the window measured with a photo still holds for its next photo while nothing changed: the document's material and the thickness asked for are those that it was measured with, and the photo, taken first at that height, shows as many pieces of material, each where it lay within 2 mm. Then nothing is measured, no window asks and no head moves: a photo in some seconds instead of two minutes and more.

  Otherwise the red dot measures again, and the answer says why: another material or thickness, a piece moved, added or taken away, or heights that don't say what they were measured on, as those of a file of an older Promptline, of `measure_height` or of *Measure Height* in the window. `measure: true` measures all the same. A thicker sheet of the same size in the same place may go unseen: give its thickness, or measure.

*Place on Material* goes one step further: from the material on the bed to xTool Studio in one click.

- **Order.** *Photo with Height* as above. Then the selection, else everything drawn in visible layers that aren't locked, without helpers or the variants B and C, goes onto the middle of the largest piece found, as one step, *Place on the material*.
- **Its size.** The design keeps its size: never larger or smaller. It turns as the piece lies, or a quarter more, wherever it then lies wholly on the piece, 2 mm from its edges; a round piece keeps it upright.
- **xTool Studio.** Where it lies wholly on the piece, Promptline opens the drawing in xTool Studio at once. Where it is larger than the piece, it stays upright in the middle, and the sheet says to move it or make it smaller first.
- **Not yet tested** on an X1, as *Photo with Height* and the measurement itself; the sheet marks it *Experimental*.

*Detail Photo (Close Camera)* joins photos of the close camera into one sharp photo of an area.

- **The area.** The selection's box, else the largest piece of the zone, else the whole bed. A selection beyond the bed is refused.
- **Order.** A window of Promptline asks first, with how many stops and about how long: some 7 s a stop, 1 to 2 minutes for the whole bed. With the lid closed and the fill light on, the head stops in rows over the area, each row the other way. At each stop it waits 1.5 s until the head stands still, as xTool Studio does, and the close camera takes its 130 × 150 mm, made straight as a single photo of it, and lays it where the head was, at least 20 mm over the next.
- **The seams.** The photos meet without doubling and without steps of light: the light of each photo, in blocks of 2 mm, blends across all of the overlap, so the fill lamp's fall-off leaves no edge; the detail, its fine structure, changes within a millimetre in the middle of the overlap, so that nothing shows twice.

  Once all photos are taken, Promptline matches each two that overlap, on their fine structure, and fits from all matches at once how high the material really lies and where the head really stopped: a material 2 to 4 mm higher or lower than said, or a head that stops some tenths of a millimetre off, would otherwise show as a step at each seam. It then lays all the photos again, each made straight at the height found and moved where the head stood. A match that disagrees with the rest is left out, and a fit that finds what can't be keeps the photos where they were.

  On synthetic photos through the X1's real camera model, the seams meet within 0.13 mm; on real photos of an X1 within some 0.2 mm. [Decision 0495](decisions/0495-the-detail-photo-matches-its-photos-where-they-overlap-and-blends-their-light-and-their-detail-apart.md) says what was wrong before and why.
- **While it runs.** The canvas shows each photo where it lands, as the bed's photo under the drawing, and the bar above it counts the photos; the sheet steps out of the way and comes back at the end with what became of it. The bar's button and Escape cancel after the photo of the moment, as the sheet's button. At the end, on a cancel or an error, the head goes home and the light goes back. Where you open the lid meanwhile, the photo ends and the head stays where it is.
- **The result.** The detail photo replaces the photo of the bed, camera near, with the material and the zone found on it, as one step. It comes at 8 px/mm; an area of more than 8 million pixels comes at less, about 6.4 px/mm for the whole bed.
- **Its height.** Each photo is made straight at the top of the material, as the overview camera's: at the height that the red dot measured, else for the thickness of the field above the honeycomb. So an engraving on the material lies where it is, and a design laid over it lands on it again. The close camera was calibrated at the laser's working plane, where xTool Studio raises the material for its close-up photos; Promptline leaves the bed down, where the top of 3 mm plywood lies some 92 mm farther from the camera, and the photo still has some 12 pixels a millimetre there. A bed that stands raised brings the material as much nearer.
- **Its place.** The close camera's photo is 130 mm across and 150 mm down, the laser's spot 115 mm from its left and 135 mm from its top, as xTool Studio lays its close-up photos. The camera's sensor lies on its side, and its calibration describes its photo turned a quarter to the left: Promptline turns the photo first, then makes it straight, as xTool Studio does. A single photo of the close camera, *Take photo* with the close camera and the chat's `capture_bed` with `near`, and its live video lie the same way.
- **The chat.** `capture_detail_photo`, with an area or without, after the same window.
- **Not yet tested** on an X1 by Promptline: the place and the depth follow xTool Studio's close-up photos and their log, which Promptline's straight photo matches to a grey level or two at the depth that xTool Studio used.

The photo lies where xTool Studio puts its own.

- **Its place.** xTool Studio's canvas of the X1 is the frame of the overview camera, 782 × 360 mm with the photo from its corner, and the laser's origin lies in it at 92 mm across and 13 mm down, its co2Origin. So the photo lies 92 mm left of and 13 mm above the artboard, and *Open in xTool Studio* moves the objects back by as much, or by where the document's photo lies, so that they lie on the same material there.
- **Its height.** The photo is made straight for the top of the material: the red dot counts from a zero at the depth of 34.5 mm in the camera's frame, just below its calibration board, as xTool Studio's thick_offset says, and a height measured puts the photo that much above it. Without a height, the photo lies at the thickness of the field above the honeycomb. Where the bed stands raised, Promptline asks the X1 by how much, moves nothing, and lays the photo and the live video for the material there. In the close camera's frame the dot's zero lies 153.1 mm deep with the bed down, as the distance and the height of xTool Studio's measurements add up.
- **How well it matches.** On xTool Studio's own photo of the bed, Promptline's straight photo of the same picture matches xTool Studio's to a few tenths of a millimetre in depth. The test cross corrects both numbers for an X1 that differs, and what it found holds for that X1 alone: another one, paired in its place, starts with xTool Studio's numbers again.

### Live video

*Live video* shows what a camera of the X1 films, as it films it, at up to 20 pictures a second.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/live.dark.png">
  <img src="images/screenshots/live.png" alt="The live video of the X1 under the drawing: six wheels laid onto a rest of plywood with four holes, on the honeycomb." width="1280">
</picture>

- **One camera at a time.** *Overview* and *Close-up* above the picture switch between the camera in the lid and the one on the head, in the sheet and on the canvas alike; a still of the other camera lies below it, *Close-up · Still · tap for live video*, and a click on it switches.
- **On the canvas.** The video button in the bar at the bottom of the canvas, beside the material preview, or *Live Video of the X1* in a right click on the canvas or the search of commands, lays the video under the drawing, where the bed photo lies: made straight with the camera's calibration at the thickness of the field, or the height that the red dot measured, so that a piece on the bed lies under the design for it. It moves and zooms with the view. A small bar above it says *LIVE* with the pictures a second, the two cameras, and a button that stops it.
- **In the sheet.** *Live video* under *Take photo* opens a small picture of 16:9 under the button, the close camera turned a quarter, as it is mounted.
- **Zoom and full screen.** The wheel or a pinch on the touchpad zooms the sheet's picture about the pointer, up to 8 times, and a drag moves it, never past its edge; a double click zooms in 2.5 times there or fits it again. The buttons in its bottom corner, which show while the pointer is over it, zoom out, fit, zoom in and show it full screen, and with the picture focused the keys + − 0 and the arrows do the same. Full screen ends with Esc or the same button, and the sheet stays open under it.

  While the picture is zoomed or full screen, it is drawn at the camera's own size, up to 1920 × 1080, so that a zoom shows the camera's detail rather than the small picture's pixels. The zoom stays as it is on going to full screen and back, and fits again for the other camera.
- **On the phone.** The tab *Live* of [Promptline Lite](phone.md#live-video-of-the-x1) shows the same video on a paired phone, full screen and zoomed by two fingers if you like, with picture in picture over the home screen. Promptline stays the only client of the X1: it passes the video on without making it again, once for all phones, and the camera is the same for the window and every phone, so a switch on one switches it on all.
- **Only while you watch.** The video runs only while a window or a phone shows it, and stops when the last one goes. The window stops watching when the sheet closes, the window is minimised or hidden, and after about 10 minutes without a click or a key; a phone stops when its page goes behind another app without picture in picture, after 10 minutes without a touch, and after 30 minutes in picture in picture. The video ends when the X1 is unpaired or the app quits. A photo, a measurement by the red dot or the chat's `capture_bed` pauses it and starts it again afterwards.
- **Elsewhere.** The X1 sends its video to one client at a time. Where Home Assistant or xTool Studio shows it, the sheet and the bar say *The X1 is showing its live video elsewhere right now, for example in Home Assistant or xTool Studio.*, with *Try again*; Promptline never takes it back by itself. Where the X1 is off or not connected, they say *Live video not available – The live video appears as soon as the xTool X1 is switched on and connected.*, never an empty black box.
- **How.** As ha-xtool does: a socket of its own for the video with its own heartbeat every 3 s, the camera started and stopped by name, a new start only once a stop has ended, and the H.264 parameter sets kept and put before every key picture. Promptline decodes the video in the window with WebCodecs and draws only the newest picture; the drawing itself isn't drawn again for a picture of the video.
- **The chat.** `live_view` switches it on and off on the canvas, for the user to watch, or with `phone` on the paired phones, and says how it stands.
- **Not yet tested** on an X1: the protocol follows ha-xtool, and the picture is assumed to cover what the camera's photo covers, so that the calibration of the photo lays it straight.

### Inside a crystal

With its UV module of 5 W, the X1 engraves inside a block of K9 crystal: xTool Studio's mode *Inner engraving* burns a cloud of points, each a tiny crack in the glass, that shows a picture, a text or a body in 3D floating in the block. Promptline draws that cloud, shows it in 3D in the block and writes the file for xTool Studio ([decision 0630](decisions/0630-a-crystal-is-the-front-of-its-block-and-promptline-makes-its-points.md)).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/crystal.dark.gif">
  <img src="images/screenshots/crystal.gif" alt="A block of crystal turning once: an armillary sphere of tiny points in it, 50° N below, and its sizes in mm along its edges." width="830">
</picture>

- **The block.** The machine *xTool X1 · inside crystal* makes the artboard the front face of the block, 50 × 80 mm and 50 mm deep, as xTool's own crystal stands. The inspector of the artboard takes the size of your block: its width and height, its depth from front to back, the margin that the points keep from its faces (2 mm), the distance of the points (0.07 mm; xTool recommends 0.1 mm at most) and of their planes in depth (0.07 mm), and its shape, a block or a heart.

  Or a click on a block that is sold sets all at once: 50 × 80 or 80 × 50 × 50, 70 × 100 × 60, 200 × 140 × 50, cubes of 60 and 80, the iceberg of 103 × 130 × 50 and hearts of 95 × 80 × 40 and 125 × 105 × 60 mm. The canvas, the check, the pictures that the chat generates, the view in 3D and the file all go by that size.
- **Anything in the glass.** Every object becomes points, a picture as well as a text, a shape, an SVG or a path: *Flat* is one plane of points, for a photo, a text or a logo; *Extruded* a body with straight sides, for letters in 3D; *Relief* a surface whose depth follows the picture, its depth map where it has one, else its brightness, the 2.5D of a portrait; *Body* a closed body round its middle, a picture rounded by its depth map, a shape swollen like a cushion. For each the inspector sets how deep its middle lies behind the front, how thick it is, how dense its points are and, for a flat one, in how many planes; a body is a shell of points or filled through; a picture can be inverted, so that its light parts make the points.
- **Real models in 3D.** A file of STL, OBJ, PLY, 3MF, AMF or GLB dropped into the chat goes into the block as a model closed on every side, at its size, which the agent sets; a PLY without faces is a cloud of points and comes as it is. The agent also builds a closed model itself from a description, or from a picture, of spheres, boxes, cylinders, cones, rings, hearts, outlines extruded or turned, joined, cut and rounded into one body. It turns the model to show another side to the front, and the canvas shows it from the front.
- **A picture becomes a model in 3D.** *Make a 3D model* in the inspector of a picture in the block, or the chat with a photo of the drawing or of the chat, makes a closed model of its subject, all sides and the back guessed, and puts it in the picture's place, as large and at its depth; the chat keeps the picture where you ask. [TripoSR](https://github.com/VAST-AI-Research/TripoSR), free under the MIT license, makes it here on the computer, in a worker of the window: in seconds on the graphics card through WebGPU, else in a few minutes on the processor, as the bar above the canvas shows. Promptline downloads it once, 485 MB, when the first model is made, never before, from a pinned revision on huggingface.co, and keeps it only where the SHA-256 of each file is the one it expects.

  A photo can show its subject on any background, such as a figure on a chair: where the background isn't clear, [ISNet](https://github.com/xuebinqin/DIS), free under the Apache license, cuts the subject out first, here on the computer too, in a second on the graphics card and in a few on the processor. Promptline downloads it once, 179 MB, with the first picture whose background isn't clear, and keeps it only where its SHA-256 is the one it expects; where it doesn't come, a plain background is made clear as before ([decision 0638](decisions/0638-isnet-cuts-the-subject-of-a-photo-out-before-triposr-sees-it.md)).

  The photo should show one object whole; a photo of a whole scene makes no good model. A description or an idea becomes a model the same way: the chat has the picture model draw it first, then makes the model of that picture. Where you ask for it and have given a key of [fal.ai](https://fal.ai) in the settings, the chat has TRELLIS make the model online instead, finer, in a minute or two, for about $0.02 a model: the picture goes to fal.ai then, at most 1024 pixels on its longer side, and its model comes back ([decision 0633](decisions/0633-a-picture-becomes-a-model-of-3d-by-triposr-here-or-by-fal-ai-where-the-user-asks.md)).
- **Models and shapes become one body.** The chat joins any model of the crystal, one that TripoSR or fal.ai made of a picture or one of a file, with the shapes that it builds, and with other models: a figure on a round base with a soft seam, inside a heart, or with a name cut out of it. The joined body is closed and has no surfaces inside where its parts overlap, which two models side by side would show as points in the glass; it lies where the model lay, as large as it was, and takes its place. Promptline turns the mesh of each model into a field of the distance to its surface, the way it builds its own shapes, on a grid of 160 steps along the model's longest side, so that a model of TripoSR joins in about a second.
- **In 3D.** *Show in 3D* in the inspector, *Show the Crystal in 3D* in the search of the commands or the chat open the block in a window of its own: the glass with its edges, its width, height and depth in mm along its sides, and the points inside, as they will be engraved, which follow every change. A drag turns the block freely, round any axis and over its top as well, as a hand turns a block of glass; a drag with the right button moves it, the wheel zooms, and the arrow keys turn it by 15°. A double click, or a view, *Angle*, *Front*, *Side*, *Top* or *Back*, brings it back.

  Below it stand the size of the block, the box of the engraving and how many points it has, and a warning where points lie outside the margin, where more points than xTool Studio takes would come, or where the block is thicker than the 50 mm that the X1 takes on its whole bed. A system without WebGL, such as a server without a graphics card, shows no view of the block but says so, and keeps its sizes, its warnings and its export.
- **For xTool Studio.** *Export for xTool Studio* writes the points as a PLY, exactly those shown, in mm, the front face up; xTool Studio imports it under *Inner engraving* as a point cloud model. Choose *Keep size* there, so that it keeps its millimetres and the distance of its points, and keep the file under 100 MB. The export also writes STL, OBJ, 3MF, AMF or GLB, a closed mesh of the bodies, for xTool Studio to make its own points of.
- **The chat.** `set_crystal` sets the block, `place_in_crystal` how and where objects lie in it, larger, smaller, deeper or thicker, `add_3d_model` and `turn_3d_model` put in and turn a model, `render_crystal` shows it from views for the agent to look at, `show_crystal` opens the view in 3D, and `export_crystal` offers the file. [The tools](mcp.md#the-tools) say more.
- **Not yet tested** on an X1 by Promptline: the cloud of points follows what xTool says of its mode *Inner engraving* and its files, and the block thicker than 50 mm only in the strip of 60 mm at the right edge of the bed, where the X1 takes thicker glass.

### Round a cup on the X1

*Experimental: no X1 has engraved round a cup from Promptline yet.* With its rotary attachment RA3, the X1 engraves round cups, tumblers, bottles, pens and rings. *X1 · Rotary* in the inspector of the artboard, the machine *xTool X1 · rotary* in the setup and in the settings, or `set_cup` in the chat, which calls it `x1-rotary`, makes the artboard the surface of the cup unrolled, upright as the cup stands, just as [for the O1](#round-a-cup) ([decision 0709](decisions/0709-a-cup-stands-upright-for-the-x1-too.md)):

- **Its size.** *⌀ top* and *⌀ bottom*, 5 to 200 mm, the *Handle* in degrees, and *H*, how long the design is along the cup. The X1 starts with a mug of 80 mm. A cup that you drew for the O1 comes along with a click on *X1 · Rotary*, and goes back the same way.
- **All round.** The left and the right edge of the artboard are the same line on the back of the cup, or the two sides of its handle, and its middle is the front. A design that goes all round has to end at both edges alike, such as a pattern whose width goes into the width of the artboard without a rest, or a picture that Promptline [makes to go all the way round](pictures.md#all-the-way-round-a-cup). What reaches over an edge is an error of the check.
- **What holds it.** *Jaws outside* and *Jaws inside* are the chuck, *Rollers* the rollers of the RA3. *Top at the motor* or *Bottom at the motor* says which end lies at its motor, which is at the left in xTool Studio: the top, unless you choose, as xTool shows a tumbler, and always the wide end of a cup that tapers, which xTool wants there where the RA3 is tilted.
- **What it does there.** Lines, areas, texts and pictures. xTool Studio offers no cut round a cup, so a layer that cuts stays out of the job, and the check says so. Each layer runs on its module as on the flat bed, but the CO2 doesn't work with the rollers: a layer that names no module runs on the diode there, as in xTool Studio.
- **The check** also warns where the RA3 doesn't hold an end of the cup, 5 to 130 mm across for the jaws from outside, from 95 mm with their extensions, and 5 to 100 mm for the rollers; where a cup that tapers or lines are on the rollers, which xTool advises the chuck for; and it is an error where a layer names the CO2 on the rollers.
- **A cup that tapers** comes out narrower towards its narrow end. In the chuck, the export turns on xTool Studio's image correction for areas and pictures, which widens them there; lines stay as they are. xTool advises against it for a design that goes all round: Promptline leaves it off for [a picture made to go all the way round](pictures.md#all-the-way-round-a-cup), and for another such design you turn it off in xTool Studio.
- **In xTool Studio** the project opens in the mode of the chuck or of the rollers, the design turned by 90° as the RA3 holds the cup, in the automatic mode of the RA3: close the lid and press the button that models the cup, and Studio measures how thick it is, how it tapers and where it begins, before anything else runs. Then look where the design lies and move it along the cup where it has to go.
- **Projects of xTool Studio** round a cup open on *xTool X1 · rotary*, upright again, with the diameter that Studio measured or you typed there. They come back as a straight cup without a handle, as Studio's project keeps no more of its shape.
- **No photo of the bed.** A photo of the flat bed, a height of the red dot, *Place on Material* and *Align to marks* have no place under a cup: the sheet of the X1 offers only the live video there, and a photo that lay under the drawing goes as you choose the cup. A cup has no back to engrave as a second side either.

How the project says all this comes from xTool Studio 1.11 itself, its extension of the X1 (JS001) and its editor:

| What | In the project | Where it comes from |
| --- | --- | --- |
| The mode | `LASER_CYLINDER_CATCH` for the chuck, `LASER_CYLINDER_ROLLER` for the rollers | The editor keeps the two apart by the name of the mode; an older project says `LASER_CYLINDER` with `rotaryAttachmentType`, which Promptline reads too |
| The RA3 | `rotaryAttachmentModel` is `ra3`, its automatic mode; `ra3_manual` is the other | The menu of the mode in the extension |
| The jaws | `rotaryAttachmentGripMode` is `external` or `internal` | The same menu; `external` where it is missing |
| How round | `diameter` in mm and `perimeter`, π times as much to a tenth | The fields of the manual mode, which takes up to 200 mm; the automatic mode writes over them as it measures |
| The canvas | 770 × 630 mm, the length of the cup from left to right and the way round it from top to bottom | The area of the mode and the lines that Studio draws at 0°, 90°, 270° and 360° |
| Where the cup begins | 125.5 mm from the left, and 15 mm on where the jaws reach over it | The place of the RA3 until Studio has measured the cup |
| The processes | Lines, areas and pictures, no cut | The list of processes of the mode |

All that a project leaves out, xTool Studio fills in: the order of the paths, the distance and the height, which it measures.

- **Not yet tested** on an X1: where the design lands along the cup, which way up, and whether the image correction widens it by the right amount. [The checklist](#x1-with-a-cup-on-the-ra3) says what to look at.

## O1

The O1 Omni Printer prints with UV ink, in colour and in white, on its small board, 330 × 122 mm, on its large board, 330 × 420 mm, and round cups on its rotary attachment. It cuts nothing. In Promptline it is three machines, one for each: *xTool O1 · large board*, *xTool O1 · small board* and *xTool O1 · rotary* in the inspector of the artboard, in the setup and in the settings, and `o1`, `o1-small` and `o1-rotary` in the chat.

- **What prints.** A new drawing for the O1 starts with one layer, *Print*. A layer that prints, engraves or engraves in raster prints, its shapes filled as they are drawn, a line in its own colour and width over the fill, a gradient as a picture of it, its pictures as they are; a layer that cuts or scores shows in xTool Studio but stays out of the job, and the check says that the O1 doesn't offer it.
- **Alignment marks.** Where a plate of the O1 has lines cut after the print, *Open in xTool Studio* adds three marks beside the design, which the O1 prints with it, so that the X1 or the C1 finds the print and cuts its lines onto it. A picture with [print passes](#prints-on-top-of-each-other) gets them with its first print alone, as the later prints land on the same object at the same place: see [Print on the O1, cut on the X1 or the C1](#print-on-the-o1-cut-on-the-x1-or-the-c1).
- **Open in xTool Studio.** The project opens in xTool Studio's mode *UV print* on the board of the artboard, as xTool's own projects of the O1 do: white under the colour, one layer of each, at 720 dpi. Set white, varnish and the quality there for the material; Studio prints. A picture with [print passes](#prints-on-top-of-each-other) opens as one project for each print, its inks set already. Lay the board in the O1 that the drawing is made for, as xTool Studio checks it before it prints.
- **Projects of xTool Studio.** A project of the O1 opens on its board, its prints on a layer that prints, its pictures on one that engraves in raster.
- **DTF and DTG.** xTool Studio offers them only on an O1 that prints on textiles; Promptline doesn't write them.
- **What moves.** Promptline moves the O1 only for a scan of its board that the user starts and confirms, and prints nothing: xTool Studio prints ([decision 0381](decisions/0381-the-o1-is-read-and-its-board-comes-from-xtool-studio.md), its scan by [decision 0496](decisions/0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md)).

### The board under the drawing

- **The scan from xTool Studio.** Each time xTool Studio shows the O1's board, it keeps the picture that it put together from the O1's scanner, 10 pixels per mm. *Fetch last scan* takes the newest of them, of the paired O1 where Studio keeps one of it, cut to the board, or the scan that *Start scan* made where that is newer: the artboard becomes the board that it shows, the scan lies under the drawing, and the material on it is found as on a scan of the C1, the board's own grey left out. This is one step, which undo takes back, and needs no pairing; `fetch_o1_scan` does the same in the chat.
- **Start scan.** Paired, the O1 scans its board as xTool Studio does ([decision 0496](decisions/0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md)):
  - First Promptline asks the O1, which moves nothing: whether its lid is closed, which board lies in it, whether it works on something else, and how its scanner is calibrated. An open lid, the board for textiles and a busy O1 say so, and nothing starts.
  - A window of Promptline then names the board and the time, about 1 minute for the small board and 2 for the large one; only its default button starts the scan.
  - The O1 goes home, measures how high the board stands, at one place on the small board and two on the large one, raises its scanner by the offset that it keeps, and runs it along the board once for each strip, at xTool Studio's speeds.
  - Promptline fetches each strip and stitches the board, 10 pixels per mm, by the O1's calibration, brightened as Studio does. The bar above the canvas and the sheet say each step, such as *The O1 measures how high the board stands … (2 of 5)*.
  - The scan lies under the drawing as one step, the artboard that board, with the material found, and stays the last scan until xTool Studio keeps a newer one. `fetch_o1_scan` with `start` does the same from the chat, after the same window.
  - Nothing prints, and nothing else of the O1 moves. Where a measurement fails, the sheet says why, such as a dirty window of the scanner, and the O1 leaves its mode of measuring.
  - Where the O1 can't go home, its first move, it scans nothing, and the sheet says so in place of its bare code, such as *1*: check that its lid and doors are closed, that the board lies flat in its place, that nothing is in the way of its head and that it shows no error, then start the scan again. Promptline doesn't try again by itself: each try moves the O1. Or scan the board in xTool Studio and take that scan with *Fetch last scan*, or `fetch_o1_scan` without `start` in the chat.
- **The exact outline of each blank** *(experimental: measured on synthetic scans and on one real scan of the O1, never yet printed on)*. Every scan of the board, by *Fetch last scan*, *Start scan*, `fetch_o1_scan` and the series below, finds each blank by its exact outline ([decision 0522](decisions/0522-blanks-on-a-scan-are-traced-exactly-along-their-rim.md)):
  - First roughly, by its colour, its texture and the edges round it, at 2.5 cells per mm; clear acrylic and glass, which show the board through them, by their rim alone.
  - Then along its rim at the scan's full 10 pixels per mm: across the rim at each 0.2 mm of it, the step from the board to the blank is read every half pixel and found to a fraction of a pixel, the same step all round, so that a shadow, a stripe of the scanner, a speck of dust or print near the edge doesn't pull it away.
  - Then fitted: lines, arcs and, where neither fits, smooth curves, with the corners where they meet and the rounded corners between two lines. How far the rim lies from that shape, the root of the mean square and the largest in mm, comes with each blank.
  - On thick material, the outline is the edge of its top face, where the print lands; the shadow and the side beside it are left out.
  - Coasters, cards and slate that cover most of the board are told apart as well, as three round coasters in a row on the small board: what the board looks like is measured only where it is bare. A hole in a blank stays a hole, also in clear acrylic, whose rim shows only on the side of the light; look at the outline where the blank is glass or has its protective film on, as a hole can still be missed there.
  - The canvas shows it grow: orange as found roughly, blue as the rim is followed, green once fitted. It runs in a thread of its own, about 2 s for the large board, and the answer says how long it took.
  - A blank whose rim didn't show all round, or whose shape doesn't fit it closely, is counted as unsure, and the sheet says so. **Trace blank** in the O1's sheet then takes a click on the blank, or on its rim: its rim is followed round that point alone, and its outline is added as a green helper marked as traced, the blank a piece of the bed in place of what the scan found there. That is one step, which undo takes back. `trace_blank` does the same in the chat, with a point in mm or without one for every blank.
  - A picture or a series onto an outline drawn by hand on the scan is refused in the chat, naming `trace_blank`: a hand-drawn outline rarely follows the rim.
  - On synthetic scans of the night light's arch, the outline lies within 0.005 to 0.09 mm of the true one (root of the mean square) on wood, card of every colour, mirror and frosted acrylic, clear acrylic and glass, film with bubbles, leather, cork, slate and printed card; within 0.11 mm on brushed metal, whose streaks run along its edge. On a real scan of a clear acrylic arch on the large board, the rim was found all round but for about 12 mm where it doesn't show, and the fitted outline of 7 lines and 6 arcs lies 0.04 mm (largest 0.2 mm) from it.
  - *Align to print* stays as it was: it aligns a picture to an earlier print, not to the blank's rim.
- **Pairing.** The O1 is found in the network as the X1 is and paired by its button. Paired, *Take the board in the O1* reads which board lies in it, the large or the small one, and makes the artboard that board; for the board for textiles it says so, and the board is chosen in the inspector.
- **Printing on it.** Placed on the material, the drawing opens in xTool Studio on the same board, where the board lies as it was scanned.

### Prints on top of each other

*Experimental: no real O1 printed them yet.* A picture on a plate of the O1 can print more than once on the same object at the same place: a print of colour, then one of white only where the picture needs it, then varnish, each a print of its own of the O1, *Print 1*, *Print 2* … in the order that they print. All of them come from the one picture, so they lie exactly on each other, never from pictures made anew for each layer. Choose the picture, or a group around one picture; its inspector shows *Prints on the O1*:

- **Presets.** *Acrylic from behind (night light)*: clear acrylic printed on its back, *Print 1* colour with nothing white under it, *Print 2* white, both mirrored, the white's small holes filled and its edge 0.2 mm inside the colour. *Colour · White · Colour* for clear material seen from both sides. *UV-DTF sticker*: colour on white, then gloss varnish. *UV-DTF with gold*: colour on white, then the varnish that gold foil sticks to.
- **Each print** has a name, an eye that leaves it out of every file, arrows for its place, and its ink: *Colour*, *Colour on white* (as a picture prints without passes), *White*, *Varnish* with *Gloss*, *Matte* or *Gold foil*, *Raised white* and *Raised varnish*, built up to a height, and *Relief*, from the picture's depth map (*Depth map* in the inspector). White can shrink by *White smaller*, 0.1 to 0.3 mm, so that no white edge shows beside the colour; raised ink and a relief take a height, 0.1 to 7 mm.
- **Where a print prints.** Its mask is a recipe on the picture's own pixels, kept with the project and made at the picture's full size when it opens in xTool Studio:
  - It starts on all of the picture, on what isn't paper white, or on nothing.
  - The picker takes a colour off where you click on the canvas, or adds it, as a magic wand: *Tolerance* in %, *Connected* for only the area that the click reaches, else that colour all over. The brush paints the mask on or off, so many mm wide, and its stroke shows as you draw it.
  - *Fill holes* fills holes up to an area in mm², such as the light middles of stars, *Remove specks* takes small islands away, *Grow* grows or shrinks it in mm, *Smooth* rounds its edge, *Invert* turns it round.
  - The canvas tints the mask of the print being edited as it changes: blue for colour, pink for white, amber for varnish.
- **On material.** *On material with white* and *On material without white* show all prints over the board's scan, the colour clear as UV ink is, the white covering, varnish shining a little and gold as gold; without a scan, on grey.
- **Align to print.** For a second print on an object that the O1 printed before, scan the board (*Start scan* or *Fetch last scan*) with the print on it: *Align to print* turns the picture by up to 3° and moves it by up to 12 mm until its edges lie on the print's, as one step, and says by how much and how far parts of it still lie off, such as *0.14 mm*.
- **Open in xTool Studio.** Each print opens as a project of its own, all on the same place: *Night light – Print 1 (Colour)*, *Night light – Print 2 (White)* …, or one print by *Open in xTool* in its row. Each file sets the O1's ink of its print: `C`, `WC`, `W` or `V` in xTool Studio's terms, the white and the varnish where the mask is, by the clear pixels of the picture, never a shape filled white, raised ink with its height, varnish with its finish, a relief with its depth map. Print them in their order, the object left where it lies. Mirroring is done on the pixels, so xTool Studio's own mirror stays off. *Save xTool Files…* in the File menu writes the same files.
- **With a cut after.** Where the X1 or the C1 cuts the plate out after, as the outline of a night light, the bar of the steps shows each print as a step of its own: *1 · O1 prints pass 1*, *2 · O1 prints pass 2*, then *3 · X1 cuts*. Each step opens alone with its button on the bar, and a print's *Open in xTool* in the inspector opens its step: a print after one that isn't done asks first, as a cut does. Each print counts with its own height under the cut, raised white of 3 mm warns before the X1 cuts over it, and *Open in xTool Studio* of the plate opens its next step.
- **The ink of the price.** Each print counts the ink it lays: its layers of colour, white and varnish, raised ink and a relief by their height, only where its mask prints. What a mask covers is measured on a small copy of the picture a moment after each change and kept as part of that step, so that undo takes it back with it; until then, the last measure counts, and a mask never measured counts all of the picture. A relief counts its full height all over, the most it may take.
- **White is a print, never a shape.** xTool Studio prints a shape filled white on the O1 as an outline, so the chat may not draw one there: `add_shape` or `update_object` with a white fill on a layer that prints on the O1 is refused, naming the print passes.
- **The chat** does the same with `add_print_pass`, `update_print_pass`, `set_pass_mask`, `align_print_to_scan`, `preview_print_passes`, `list_print_passes` and `open_in_xtool` with `print`, or `open_step_in_xtool` with the step that `list_print_passes` names where a cut follows ([the tools](mcp.md#the-tools)).
- **Not written.** UV-DTF prints on the flatbed in the mode *UV print*, as the presets are flat; xTool Studio's mode for a roll of film and its layered spot printing are not written.

### Series on the board

*Experimental*: none of this has run on a real O1 yet. Check where the prints lie in xTool Studio before printing ([decision 0509](decisions/0509-series-on-the-o1s-board-are-placed-by-the-shapes-that-its-scan-finds.md)). Each action of the O1's sheet fetches the newest scan of the board, xTool Studio's or Promptline's own. It lays the scan under a plate made on that board, a new one where the drawing has none, and the artboard stays. The canvas outlines what the scan found and shows each print gliding onto its place, and the sheet steps aside meanwhile. It all is one step, which undo takes back. Nothing prints: *Open in xTool Studio* hands the plate over, and Studio prints. The scan finds nothing smaller than a coin: a blank or a part needs about 26 mm across, and a thin one more.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/blanks.dark.png">
  <img src="images/screenshots/blanks.png" alt="Key fobs of maple laid by hand on the board of the O1, each with the same print, turned as the fob lies." width="1140">
</picture>

- **Place on blanks.** Lay blanks such as keychains, coasters or tags loose on the board, apart from each other, and scan it.
  - The selected design, else what the plate shown draws, goes onto each blank: in its middle, turned as the blank lies, smaller where it doesn't fit, never larger.
  - Place and size the design on one blank first, and every blank of the same outline takes it the same way, its hole and its corners where they are, as xTool Studio's batch fill does.
  - `place_on_blanks` does the same in the chat.
  - **The next round.** Print, lay the next blanks on the board, scan it, and press *Place on blanks* again. The drawing keeps what the design is and what its prints are: the design goes onto the new blanks as it lay on the ones before, its hole and its corners where they are, and the prints of the round before go, as they would print once more. A print that you changed since, such as another name on it, stays, and the sheet says how many. It doesn't matter whether nothing is selected, the design or one of its prints; *Undo* brings the round before back. *Print into the jig* and *Print onto cut parts* go on the same way, the latter for parts of the same plate.

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/next-blanks.dark.gif">
    <img src="images/screenshots/next-blanks.gif" alt="Key fobs on the board of the O1, each with its print, then the next twelve, which lie otherwise: the prints of the first round are gone, and each new fob has its own." width="1024">
  </picture>

- **Print onto cut parts.** First the X1 cuts the parts of a design, then the user lays them loose on the board, any way round, and scans it.
  - Promptline tells each part by its outline and lays its print exactly onto it, with no marks and no burnt printed edges.
  - It finds a part turned or touching another part.
  - A part turned over gets no print, as its back lies up: the sheet says which one, to turn it over and scan again.
  - The parts are the closed shapes that the X1 cuts. A print is what the O1 prints that lies on a part.
  - The sheet says the parts not on the board and the outlines that are no part, such as an offcut.
  - The bar of the steps then counts the steps of the cut plate as done, its print included, as the parts lie cut on the board and their prints go onto the board's plate. It goes on with the board's print, and no print step of the cut plate adds alignment marks.
  - `print_onto_cut_parts` does the same in the chat, and with `mirrored` it prints onto the back of a part turned over.
- **Make a jig.** Select the outline of a blank, or lay one blank on the board and scan it.
  - On a new plate of the X1, Promptline draws a jig with a pocket for each blank that the board takes. Each pocket has 0.3 mm of room round the blank and a notch at its top to lift the blank out. The jig's bottom right corner is cut off, so it lies only one way round.
  - An L-shaped corner stop comes with it.
  - The X1 cuts both. Lay the stop into the top left corner of the board and the jig against it.
  - Save the jig as a template to use it again: it stays a jig.
  - `make_jig` does the same in the chat, with the number of pockets, the room, the board and the stop.
- **Print into the jig.** Lay the blanks into the jig and the jig onto the board. The selected design goes into every pocket, for one print job. The jig lies where the scan finds it, else against its corner stop, and the board shows its outline and its blanks there. `fill_jig` does the same in the chat.
- **One sheet for print and cut.** *Nest on One Sheet: O1 + X1 (330 × 320 mm)* under *More › Arrange* in the inspector, there where the drawing has a plate on the O1's board, or `nest_objects` with `sheet` in the chat, nests within the sheet that both machines take. Each plate is used from its top left corner, and its corners are marked. The same layout then prints on the O1 and cuts on the X1, or on the C1 with its 304.8 mm mat, laid into the corner that each counts from.

### Round a cup

On its rotary attachment, the O1 prints round cups, tumblers and bottles. *O1 · Rotary* in the inspector of the artboard, or `set_cup` in the chat, makes the artboard the surface of the cup unrolled, as xTool Studio lays it out:

- **Its size.** The inspector then shows the cup instead of the width: *⌀ top* and *⌀ bottom*, the diameters where the top and the bottom of the artboard lie on the cup standing upright, the same for a straight one, and *Handle*, the degrees round the cup that a handle takes, which nothing prints on. The artboard is as wide as the cup is round at its widest end, less the handle, and *H* is how long the print is along the cup. A cup of 100 mm without a handle is 314.16 mm wide, as xTool Studio starts before it measures one.
- **A cup that tapers** prints narrower towards its narrow end: the inspector says by how much, such as *23 % narrower at its narrow end*. The export turns on xTool Studio's image correction for such a cup, which widens each object there so that it prints as drawn. Widened, a design that goes all round would lie over its own beginning: Promptline leaves the correction off for a picture that it made to go round, and you turn it off in xTool Studio for another such design.
- **A picture all round.** *Picture Round a Cup…* in the **+** menu makes one whose ends join so that nobody sees where it begins, or joins the ends of a picture that you have ([all the way round a cup](pictures.md#all-the-way-round-a-cup)).
- **In xTool Studio** the project opens in the mode *Rotary*, its frame the artboard. Studio measures the cup on the O1 before it shows the preview, and prints.

## C1

The C1 speaks Connect over HTTPS on port 23333, which takes JSON as well as the binary messages of xTool Studio. The sheet *xTool devices* switches to it, and the chat fetches its last scan, or starts a new one, with `fetch_c1_scan`.

- **Finding and pairing.** The window finds the C1 by mDNS, with a question for the service `_ucp._tcp.local`, or at its IP address. The pairing waits for the button of the C1. Where the paired C1 doesn't answer at its address, as after the router gave it another, Promptline looks for it once more and goes on at the new address without the button: its certificate says that it is the same C1.
- **The certificate.** It is of Let's Encrypt for `<serial>.xtooldevice.com`. The pairing checks that it names the serial number that the C1 gives and pins that name ([decision 0243](decisions/0243-promptline-trusts-the-c1-by-the-name-in-its-certificate.md)); the keychain of the system seals the token of the pairing.
- **The last scan.** The fixed line scanner sees the mat as the rollers pull it through, so a new scan feeds the mat. *Fetch last scan* asks the scanner for its last result, a JPEG at 300 dpi, and downloads it.
- **Start scan.** The C1 scans the loaded mat as xTool Studio's button of the scan does ([decision 0496](decisions/0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md)):
  - First Promptline asks the C1 for its status, which moves nothing: no mat loaded, or a C1 that runs, feeds or scans already, says so, and nothing starts.
  - A window of Promptline then asks; only its default button starts the scan, and only once the window has stood there for a moment, so that a key that you still type to the chat starts nothing.
  - The C1 pulls the mat through by itself, and Promptline asks every 1.5 s until its last result names a new scan, for three minutes at most, also where the network loses an answer. The bar above the canvas and the sheet say each step.
  - The new scan lies under the drawing as the last one does. `fetch_c1_scan` with `start` does the same from the chat, after the same window. Nothing is cut.
- **The calibration.** The C1 keeps a matrix from its frame in mm to the pixels of a raw scan at 600 dpi, mirrored, and where it found a square at the top right of the mat. Promptline reads it from the store of the configuration, as xTool Studio does, since the store of calibrations answers "no plan registered".
- **The mat.** Its corner lies 1.03 mm right of and 2.52 mm below that square. Each pixel of the mat, 8 per mm, is read where the matrix puts it, and each column of the sensor is evened out against its neighbours, which takes out the fine stripes of the scan. On a C1, this lay within 0.3 mm of the picture that xTool Studio made from the same scan.
- **On the artboard.** The scan covers the 12-inch mat, 304.8 × 304.8 mm, or 609.6 mm where the raw scan is that long. It lies under the drawing as the photo of the X1 does.
- **The exact outline of a blank** *(experimental)*. `trace_blank` traces a blank on the C1's scan as on the O1's ([the O1](#the-board-under-the-drawing)), at the scan's 8 pixels per mm, the mat's colour left out. The material that a fetched scan of the C1 finds stays as it was.
- **The material.** It is found as on a photo of the X1, once the bare mat is left out by its colour: the colour beside the white lines of its grid, which show only where nothing covers them. Material of the mat's own colour isn't found; the chat then sets its zone with `set_material_zone`.

## Cutting on the C1

What Promptline draws for the C1 goes to xTool Studio as its project, where the job starts; nothing here moves the C1. What a layer prints with the ink goes there as it is drawn, as [for the O1](#o1): shapes filled, a line in its own colour over the fill, and a gradient as a picture of it.

### Weeding vinyl

*Weeding…* in the inspector, under *More… → Make*, or `add_weeding` in the chat, weeds a design of vinyl: a frame around the selection at a margin, 3 mm unless set, and lines through the empty space between its parts, across, down or both. Each line lies halfway between two parts that lie one above the other, or side by side, and runs from the frame to the frame, but stops the margin before any part in its way, so that no line touches or crosses a part and the waste peels off in pieces. The frame and the lines come as a group on the layer that cuts the design, else on the first layer that cuts, else on a new one; the check of the machine leaves their open lines alone.

### The rest of a sheet

Once the last scan lies under the drawing, *Find free area* in the sheet of the C1 makes the zone where nesting places parts what of a sheet used before is still blank:

- the sheet is found as when the scan is fetched, and its own colour is that of most of it;
- whatever on it has another colour isn't free: a hole of an earlier cut, where the mat shows, a part cut and left in, or anything printed;
- the zone keeps 3 mm from the edges of the sheet and from all of that, but a speck smaller than a square mm is dust and stays free.

*Nest on the artboard* then fills that zone, as one step that undo takes back. The C1 has no part in it: Promptline reads the scan that the drawing already has. `set_material_zone` with `scan` does the same in the chat, with another margin where wanted. Where nothing is left, the zone stays as it was.

### Cutting out what is printed

Print shapes on paper with any printer, lay the sheet on the mat and scan it, with *Start scan* or at the C1. *Cut around print* in the sheet of the C1 does the rest as one step, which undo takes back:

- it fetches the last scan and puts it under the drawing, as *Fetch last scan* does;
- what on the sheet is clearly darker or more colourful than the paper is print; the paper's colour is that of most of the sheet, and a hole of an earlier cut, where the mat shows, is no print;
- each printed shape gets a cut line 1.5 mm around it, on the first layer that cuts, else on a new *Cut* layer, as a group;
- shapes closer than 3 mm share one line, holes inside a shape stay uncut, as on a sticker, and dust and dots under 4 mm² are left out.

The scan lies in mm on the mat, so the lines lie where the print does: leave the sheet on the mat as it was scanned, and cut it from xTool Studio. Leave a mm of paper around the print, and print in colours other than the mat's, which the scan leaves out. `cut_scan` does the same in the chat, with another margin where wanted, or on the scan already under the drawing.

The same works on what the X1 and the O1 see:

- **On the X1.** Lay material printed before, such as on the O1, on the bed and take a photo, or a detail photo of the close camera. *Cut around print* in the sheet of the X1, shown while a photo of the X1 lies under the drawing, draws a cut line around each printed shape, as a group named *Photo cut*.
  - The photo lies in mm on the bed by the calibration of the camera, so the lines lie where the print does: leave the material where it was photographed.
  - The material is found on the photo as always; what it surrounds is the sheet, black print and colour alike, and so is print at its edge, which takes a bite out of its outline.
  - A hole or a holder that shows something lighter than the material, as the walls of the honeycomb or a white magnet, is no print, nor is a clamp that reaches over the edge.
  - Two boxes in the sheet say what the photo can't tell apart. *White print too* cuts around print lighter than the material, such as white ink, and so around a magnet on it as well: take the magnets off first. *Leave burns* leaves black and brown marks darker than a light material uncut, the burns of an earlier job, and black print with them. `cut_scan` takes the same as `light` and `burns`.
- **On the O1.** Scan the board with *Start scan* or in xTool Studio. *Cut around print* in the sheet of the O1, which needs no pairing, fetches the last scan, makes the artboard that board, and draws the lines, as one step; the board's grey is left out as the C1's mat is. The O1 cuts nothing itself: a laser or the C1 cuts the lines.
- **In the chat.** `cut_scan` takes `from`: `c1` or `o1` fetches that device's last scan, `photo` takes the photo or scan under the drawing. Unless given, it takes the X1's photo under the drawing, the O1's scan where the drawing is the O1's board, and else the C1's scan.

### Print on the O1, cut on the X1 or the C1

xTool Studio's multi-device mode prints a design on the O1 with three marks beside it and cuts its lines on the X1 or the C1 where the marks show the print lies ([decision 0504](decisions/0504-alignment-marks-lay-the-cut-of-the-x1-or-the-c1-onto-the-print-of-the-o1.md)). Promptline does the same with the lines you drew, not lines found again around the print:

- **The marks.** Where a plate of the O1, on its large or its small board, has something printed and lines cut after the print, a layer that cuts or scores such as a sticker's contour, *Open in xTool Studio*, the button of the O1's step on the bar of the steps and *File › Save xTool Files…* add three marks first, as one step that undo takes back, and the chat of the window says so. Each mark is xTool Studio's bullseye of 10 mm, a black dot and ring on a white disc, on a layer *Alignment marks* that prints, in a group that knows the design it frames.

  One lies above the middle of the design and two below its left and right edges, 1 mm from the bounds of the print and its cut lines; the top one moves to the left in steps of a mm until no two sides of the triangle are alike, so that a print turned or flipped doesn't match. Marks there already stay; where the design moved or changed, they go and new ones take their place. A copy of the design takes its marks along, onto another plate or into another drawing; on one plate, one set round all that it prints takes the place of theirs, as a photo wouldn't tell them apart.

  Where a mark wouldn't lie on the board, nothing is added and the chat says how far to move the design in. *Add › Alignment Marks* adds them by hand, *Remove Alignment Marks* takes them away; `add_alignment_marks` does both in the chat.
- **The O1's job** prints the design and the marks, and leaves the cut lines out, as always.
- **Then the cutter.** Tick the print done, and lay the printed material on the X1's bed, or its sheet on the C1's mat, anyhow. On the bar of the steps, the cut is the next step, on the device chosen for the plate's cut ([a project on several devices](#a-project-on-several-devices)). A plate made the X1's or the C1's in the sheet of the devices works too: its job leaves the marks and the print out and cuts only the lines.
- **Align to marks.** The button on the cut's step of the bar of the steps, or in the sheet of the X1 or the C1, each shown while the drawing has marks, or `align_to_marks` in the chat:
  - On the X1, it takes a photo of the bed with the overview camera and finds the three marks on it, within a mm or so. Then a window of Promptline asks to photograph each mark with the close camera; the head stops over each, the light on, and goes home, for a precision of about a tenth of a mm. Declined, the overview photo alone counts, which the sheet says.
  - On the C1, it fetches the last scan of the mat, which lies in mm on the mat already, and finds the marks on it, without moving anything. Start a new scan first where the sheet lies on the mat since the last one.
  - It turns and moves the marks and the cut lines onto the print, as one step that undo takes back; the canvas rings each mark found as it goes. Locked lines move too, and lose the formulas that would put them back.
  - Nothing moves where a mark isn't found, the marks lie more than about 1 % farther apart or closer than drawn, which a wrong print, thickness or material does, or they don't lie as drawn, by more than 0.5 mm on the close photos or the scan and 1.5 mm on the overview photo. The sheet says which.
  - On a plate of the O1, its canvas shows the O1's place, and the cut's step moves the lines by the offset kept for the two devices ([the offset between two devices](#the-offset-between-two-devices)). So the design comes to lie short of the print by that offset, which the sheet says, and the step's job lands on the print.
  - Then open the cut's step, or the plate, in xTool Studio: leave the material where it lies.
- **Without marks** *Cut around print* draws new lines around the print instead, as [above](#cutting-out-what-is-printed).
- **Not yet tested** on an O1, an X1 or a C1: the marks, the search and the fit ran on synthetic photos only, within 0.1 mm on the close photos and the scan and 0.3 mm on the overview photo. The sheet marks *Align to marks* *Experimental*.

### Kiss cuts and die cuts

On the artboard of the C1, the row of a layer that cuts offers how deep the knife goes, in place of the kerf of a laser, which nothing makes up for there, as a blade burns nothing away:

- **Kiss cut** cuts through a sticker only and leaves its backing whole: xTool Studio's half cut (`halfCut`).
- **Die cut** cuts through the sticker and its backing: xTool Studio's full cut (`fullCut`).
- **Material** leaves it to the material chosen in xTool Studio, which cuts through.

The export writes it into the settings of the layer in the project of xTool Studio, which has no kiss cut of its own beside them. A sheet that needs both has two layers: *Kiss cut* in orange, below *Die cut* in red. The layer below is the first in the project, so that the C1 runs the kiss cuts while the backing still holds each piece whole. `update_layer` with `cutMode` sets it in the chat.

### Sticker sheets

*Sticker* in the inspector, or `make_sticker` in the chat, prints the selection and cuts a contour at the distance outside it. A group is one sticker, with one contour round all of its shapes, and so are shapes so near each other that their contours would meet. Each other shape is a sticker of its own.

Select a sticker, its print and its contour, or only the print of a sticker that *Sticker* made, and choose *Sticker sheet…* in the inspector, under *More… → Make*. The sheet asks for:

- the size: A4, A5, the mat of the C1, or a custom size;
- the gap between the cuts of two stickers, 3 mm unless set;
- the cut: *Through, one by one*, the default, cuts each sticker out through its backing, a loose piece to peel when it's needed; *Kiss cut on the sheet* kiss cuts the stickers and cuts the border of the sheet through around them;
- the peel help of a sticker cut through: a peel tab, the default, a peel border, or none;
- registration marks at the corners of the sheet, on where the sticker is printed.

It starts with what was chosen the last time. The sheet lies at the top left of the artboard, as a helper line that no export takes. As many copies as fit go within 5 mm of its edges, 15 mm with marks, in rows that shift against each other where that brings them closer, as circles sit in a honeycomb, and turned a quarter where that fits more. Each copy is a group, and the sticker gives way to them, as one step that undo takes back. `add_sticker_sheet` does the same in the chat.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/stickers.dark.png">
  <img src="images/screenshots/stickers.png" alt="A sheet of round stickers with mountains at sunset, each with a cut line and a small tab, and a registration mark at the corner." width="1140">
</picture>

### Peel tabs and peel borders

A die-cut sticker peels more easily with a help:

- **Peel tab:** the outline cut through bulges into a round tab, 5 mm wide and 3 mm deep, at the sharpest corner under 120°, else at the point farthest to the lower right. A kiss cut across the tab's base closes the sticker's own contour, so that bending the tab lifts the sticker off its backing; the check of the machine leaves that open line alone. A tab keeps 1 mm from the other outlines that cut, or takes the next corner.
- **Peel border:** the sticker is kiss cut on its contour and cut through 1.5 mm around it. Weeding the rim first is easiest.

*Add peel tabs* in the inspector, or in the context menu of closed shapes, gives each its tab as one step; `add_peel_tabs` does the same in the chat, with another size, or a border instead. How deep each cut goes depends on the sticker paper: test both depths with a test cut on the C1 before a whole sheet.

### Folding boxes, cards and envelopes

The *+* of the tools adds, under *Cards & paper*, a *Folding Box…*, a *Greeting Card…* and an *Envelope…*, each from a sheet of its few numbers; `add_folding` does the same in the chat.

- **Folding box:** a carton with a tuck at each end, by its length, width and height inside, the thickness of the board and the width of the glue flap. The back carries the lid and its tuck, the front the bottom and its tuck, the sides a dust flap at each end. Each wall is the thickness of the board wider than the size inside, as the board folds about its middle, so that what is 60 mm long fits into a box of 60 mm. The lid and the bottom are as deep as the inside, so that their tucks slip in behind the wall across, and the sides end the thickness of the board earlier, so that the dust flaps lie under them. The tucks and the dust flaps stay the thickness of the board inside their panels.
- **Greeting card:** by its size folded, folded at its side as a book opens, or at its top.
- **Envelope:** for a card of a size, with 3 mm of room on each side: a flap on each side of the panel, which narrow towards their ends so that they don't meet in the corners. The top flap reaches over the end of the bottom one by a tenth of the height, at least 10 mm, which is where the glue goes, and folded in they cover the whole card. It opens at the side that its width gives: one for a card of 148 × 105 mm fits onto a sheet of A4, one for 105 × 148 mm doesn't.

The outline goes on the first layer that cuts and the folds on the first layer that scores, each a new layer where the document has none. The C1 presses the folds with its scoring tool (`DQ_PRESS_LINE` in the project of xTool Studio); the X1 engraves them as lines, as it engraves any line that the layer scores. The two come as a group that keeps the numbers: selected, the inspector shows them, and a new number, or `update_folding`, draws both again where they are.

**Words on a card or an envelope** (*Experimental*: not yet run on a C1). The sheet of a card asks for a name, the sheet of an envelope for an address of several lines, each with a font, and the foil of a card or the pen of an envelope; `add_folding` takes `text`, `font`, `tool`, `foil`, `pen` and `capHeight`. The words go centred on the panel that faces out once folded, smaller where they don't fit it, in the group of the card:

- a name in gold foil in *Hershey Script*, 8 mm high, on a layer of the hot foil pen (`DQ_HOT_PRESS_LINE`);
- an address in black ink in *EMS Readability*, 4 mm high, on a layer of the pen (`DQ_BRUSH_LINE`);
- the folds stay on their own layer, which embosses them.

The pen and the foil follow a line once, so only the single-line fonts are offered: *Hershey Sans*, *Hershey Script*, *EMS Readability* and *EMS Allure*. They write the names of most of Europe, such as Łukasz, Jiří, Gergő and Yıldız: a letter with a mark that a font lacks is made of its letter and its mark. A font of outlines is refused, as each letter would be drawn twice round its edge; a box takes no words, which `add_text` writes on it.

### Papercraft from 3D

*Papercraft…* under *Cards & paper* of the *+* of the tools unfolds a 3D model into the paper of a net, to cut, fold and glue; `unfold_model` does the same in the chat.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/papercraft.dark.gif">
  <img src="images/screenshots/papercraft.gif" alt="A lampshade sent as an OBJ file to the chat, unfolded into one piece with coloured faces, tabs, folds and numbered edges." width="1024">
</picture>

- **The model.** A shape of a few numbers: a box, a prism, a pyramid, a cylinder or a cone of a number of sides, an icosphere or a low-poly ball. A file of STL, OBJ, PLY, 3MF, AMF or GLB, chosen in the sheet or sent with the chat; an OBJ brings the colours of its materials and the pictures they name, read from beside it. A picture of the drawing, by the chat: the model of 3D that it holds, or one of its subject that TripoSR makes here on the computer first, so that a photo of a figure or an animal becomes a paper model, its background cut away by ISNet where it isn't clear.

  The body that SolidCraft has open, by its name where it has several. Or the drawing's own 3D view: the hull round its parts put together, or one part as a plate of its thickness. A detailed model is simplified to the number of faces asked, 300 unless asked, where it has more than 1000 triangles.
- **The net.** The triangles of one flat side of the model make one face. The faces are laid flat beside each other, fold by fold, and a face that would overlap one laid before goes into another piece: as few pieces as fit the sheet, as large as can be, with the cuts as short as can be. Promptline tries twelve ways and keeps the best. Where a cut would end in a corner where the model curves too little to leave room for a tab, it folds there instead.
- **Tabs.** Each cut edge gets one glue tab, on the side where it fits: a trapezoid that keeps inside the face it is glued under and clear of the other parts of its piece, smaller where it has to be, or a wedge with a slit where two cut edges meet in a corner. A tab that finds no room anywhere comes small, and the window says how many to cut shorter by hand.
- **Folds and numbers.** Mountain folds are orange and valley folds blue, so the canvas tells them apart. On the C1 the folds go on a layer that scores with the embossing tool, which presses them (`DQ_PRESS_LINE`), never on a layer of the pen or of the foil; on the X1 they are engraved lightly, or perforated with *Perforate*: dashes for a valley, a dash and a dot for a mountain, on the layer that cuts. The same small number stands on both sides of each cut edge, on the tab where it fits, in the single-line font, on a layer that engraves, which the C1 prints in ink (`INK_PRINT`).
- **Size and sheets.** The model keeps its size, takes the size asked for its longest side, or with *As large as the sheet* grows as large as its pieces fit. The sheet is the C1's 12-inch mat, A4, A3 or US Letter, upright on the C1 and the O1, across on the X1. The pieces are nested onto as many sheets as they take, around what the drawing has on them already, and the window shows the first of them.
- **Printed faces.** *Print* colours each face, in the model's colour or the colour asked, shaded by where it faces, or prints the pictures of an OBJ on its faces, on a layer that prints, a little past the edges so that no white shows where the knife strays. The C1 prints and cuts; the O1, which only prints, gets everything as lines to cut out by hand.
- **Live.** The canvas shows each piece as it is laid, and then each way the nesting tries; *Esc* ends the nesting and leaves the pieces in a row. The paper is one step, which undo takes back, and each piece is a group.

[Decision 0506](decisions/0506-papercraft-unfolds-models-in-promptline-itself.md) says why.

## The tools of the C1

*Experimental*: the values come from xTool Studio's own files; none has run on a C1 yet.

On the artboard of the C1, the row of a layer offers the tools that its process takes, and the values of the tool chosen, each as xTool Studio offers it; `update_layer` with `c1` sets them in the chat. Empty fields run with what xTool Studio gives a new object.

| Process | Tools | Its values |
| --- | --- | --- |
| Cut | Fine-point blade (`DQ_FINE_CUT`), the first; deep-cut blade (`DQ_DEEP_CUT`); craft knife (`DQ_CUT`); rotary blade (`DQ_DISC`); ultrasonic knife (`DQ_ULTRA_KNIFE`), and its chop and punch (`DQ_ULTRA_CHOP`, `DQ_ULTRA_PUNCH`), not in xTool Studio 1.11 yet | Pressure, speed, passes; the power of the ultrasonic knife |
| Score | Embossing (`DQ_PRESS_LINE`), the first; hot foil pen (`DQ_HOT_PRESS_LINE`); pen (`DQ_BRUSH_LINE`) | Pressure, speed, passes; foil and tip, the temperature of the hot pen in steps of 10 °C; the pen's colour and the width of its line |
| Engrave shapes | Ink (`INK_PRINT`), the first; embossed fill (`DQ_PRESS_FILL`); foil fill (`DQ_HOT_PRESS_FILL`), with its bold tip only; pen fill (`DQ_BRUSH_BLOCK`) | The fills: the distance of their lines, their angle and their pattern |
| Engrave pictures, print and cut | Ink (`INK_PRINT`) | Its print effect, and its bleed, on where it is cut |

The check of the machine knows which tool takes which shapes: a tool that fills takes closed shapes only, and a tool that follows lines takes no text of an outline font, which it would draw twice. The chat is refused either, with the way out.

### Bleed

A print that is cut runs a little beyond its cut, so that no white rim shows where the knife runs a little off (*Experimental*). A sticker's picture, with *Sticker*, *Sticker sheet…*, `make_sticker`, `sticker_from_picture` and `add_sticker_sheet`, bleeds 1 mm beyond its contour unless set, 0.5 to 5 mm, or 0 for none: its edge pixels are carried outward, the picture grows by as much on each side, and it keeps what it showed where it was. Shapes printed by the C1 take xTool Studio's bleed, on for each layer that is printed and cut unless its row turns it off.

### Vinyl in colours

*Vinyl…* in the inspector, under *More… → Make*, or `make_vinyl` in the chat, cuts a design in vinyl of several colours (*Experimental*):

- each colour, by the fill of its shapes or else their stroke, on a layer of its own that kiss-cuts, and on a plate of its own, so that each colour is its own job on its own sheet;
- the same registration marks, or the same frame, around each colour, so that the colours lie on each other when transferred;
- each colour weeded on its own, with its frame around the whole design;
- a picture is refused: vectorize it into shapes of its colours first;
- a design on a plate of the X1 is refused, whatever the artboard: vinyl is PVC, which gives off chlorine under a laser. So is one on a plate of the O1, which cuts nothing. The plates of the other colours are made on the machine of the design's plate. A layer in vinyl keeps that it is vinyl, and the check says so as an error once its plate is made on a machine whose laser cuts it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/vinyl.dark.png">
  <img src="images/screenshots/vinyl.png" alt="A sign in vinyl of three colours, a mat for each: the sun in orange, the ridge in navy, the name in red, with the same marks." width="1172">
</picture>

### Heat transfer vinyl and transfer paper

The row of a layer on the C1, *Iron-on* in the vinyl's sheet, or `update_layer` with `ironOn`, makes a layer of a material that is ironed onto fabric (*Experimental*):

- **Heat transfer vinyl**, on a layer that cuts: the export mirrors what the layer cuts, so leave *Mirror* off in xTool Studio. Lay the vinyl glue side up, its shiny carrier down where it has one, and weed it.
- **Transfer paper for light fabric**, on the layers that print and cut it: printed mirrored, a PNG picture by its own pixels, and laid face down on the fabric. The check notes a picture of another kind, which the export can't mirror.
- **Transfer paper for dark fabric**, printed as it is: its backing is peeled off, and it is laid face up.

The chat's answer says how the material irons. The check notes each layer of it once, with the same words.

### Iron-on templates

*Iron-on Template…* in the inspector, under *More… → Make* on the C1, or `add_iron_on_template` in the chat, makes a template that holds the pieces of a design ironed on in their places on a garment (*Experimental*, [decision 0507](decisions/0507-an-iron-on-template-holds-each-piece-by-its-own-outline.md)):

- **The windows.** Each piece's own outline is its window, as the piece lies on the garment, grown by 0.3 to 0.5 mm, 0.4 unless set; the design itself stays as drawn. A piece of vinyl lies glue side down, so its window is the outline the right way round, as is that of paper laid face down or face up.
- **Pieces that fit more than one way.** A piece that drops into its window turned or turned over too, such as a circle or a square, gets a small notch only where it carries print, as paper does, in its cut margin around the print, never in the print itself; its window takes the notch. One-colour vinyl needs none. A printed piece without 1.9 mm of margin for it is refused, with the way out.
- **The template.** Baking paper, cut on the C1, unless chosen otherwise: it stays on while the pieces are ironed under a second sheet of baking paper. Pen ink doesn't hold on silicone paper, so each window's number, and each template's number and colour, are cut out beside them as stencil digits and letters. Its edge follows the collar, the top edge of a bag or the brim of a cap, and a notch at each end marks the crease of the garment folded in half.
- **For a series.** Card on the C1, or 3 mm plywood or acrylic on the X1: lay the pieces into the windows, tack each through baking paper with the tip of the iron, lift the template off, and iron them all.
- **The garment.** A kids' T-shirt from 98-104 to 158-164, an adult's from XS to XXL, a tote bag, a pillow or a cap; on a T-shirt the chest, the left chest or the back. The distance from the collar, the edge or the brim and the width of the garment flat are the size's unless set.
- **One template per colour.** In the order of ironing, the lowest layer first, each on a plate of its own after the design; the plates of the X1 where the template is of wood or acrylic.
- **The guide.** The chat makes a guide of one page with a picture of each step, as a PDF on a card of the chat, like an assembly guide.

The sizes of the garments are approximations: measure the garment and set its width and the distance where it differs.

## Material tests

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/material-test.dark.gif">
  <img src="images/screenshots/material-test.gif" alt="The sheet Material test, then its grid of seven powers and nine speeds, and a cell of it saved as the preset Dark." width="1024">
</picture>

Every place that chooses a material offers the same menu: the layers panel, the sheet of the xTool devices, the material test, the kerf test, the inlay and the stamp. Your own materials come first, then Promptline's, each in its group, and *Edit Materials…* last. A label says the thickness once: *Birch plywood 3 mm*, but *Slate · 5 mm*, where the name doesn't say it. A test or an inlay may use another material than the drawing's on purpose, and keeps its own choice.

Promptline never fires the laser: it lays out a test, xTool Studio lasers it, and what the test shows goes back into your library of materials.

- **Material test.** *Material Test…* in the + menu, under *Tests*, opens a sheet: the material of your library, the drawing's to start with, and what the laser does, *Engrave*, *Score* or *Cut*. The powers and the speeds go from half to one and a half times the material's values of that process, in 5 steps each, and its passes; change them, up to 10 rows and 10 columns as in xTool Studio, and the size of a cell. While the sheet is open, the canvas shows the grid; *Add the test* lays it out as one step, selected, with the material's name above it, the powers down the side and the speeds along the top, lightly engraved. An engraving fills its squares, a score draws them, a cut cuts circles that fall out where the laser cut through.
- **Never on the design.** A material test and a kerf test lie in the largest free area of the plate shown, off what is drawn there and off the areas kept free, and on a new plate where that has no room for them. An empty plate has them 10 mm from its corner.
- **Each cell keeps its values.** A cell lies on a layer of its own with its power, speed and passes, so that the project of xTool Studio gives each cell its own values and opens again in Promptline the same, and the SVG names them on each layer's group. A grid of 10 × 10 cells makes 101 layers.
- **The best cell becomes a preset.** After lasering, click the cell that looks best, inside it even where it is only an outline: the inspector shows its values. *Save as Preset…* in the inspector, or first in the menu of a right click on the cell, asks for a name, such as *Dark*, and keeps the values as a preset of that process of the material that the grid tests. The material's layers then offer it in their menu of presets.
- **What came out on the real piece.** After a job, *How did it come out?* takes a word for each process and suggests a small step from there, and the material shows which values are proven ([Results](results.md)).
- **Kerf test.** *Kerf Test…* in the + menu lays out a comb with a row of slots and a tab, both cut with the material's values and without a kerf, by the laser module that the sheet names, the one of the settings to start with. Each slot is narrower than the tab by twice the kerf that its engraved number says, 0.05 to 0.35 mm a step of 0.05 mm apart unless the sheet says otherwise: the cut tab comes out narrower by the kerf, and each slot wider. Push the tab into the slots: the narrowest one it still goes into, tight, tells the kerf. Select the test, and the inspector offers each number as a button; the material's kerf now is pressed, and a click keeps another as the kerf of the material on the module that cut the test, measured from then on. Its layers to cut take it once the material is chosen for a drawing, and again when another module runs them. A kerf that you measured before Promptline kept one for each module counts for all of them until another test tells it. Where Promptline knows no power and speed to cut the material with a module, the sheet says so: set them on the layer *Kerf test* first, as a material test to cut shows them; Promptline never makes one up.

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/kerf-test.dark.png">
    <img src="images/screenshots/kerf-test.png" alt="The sheet of a kerf test cut by the diode of 20 W, whose comb and tab the canvas shows before they are added." width="1280">
  </picture>

- **The design takes the kerf that fits.** Where the drawing is of the material that the test tested, the click asks at once whether to bring the design to the new kerf, and lists each change, such as *Box 1 0.1 mm → 0.2 mm*: every box with finger joints and every hinge, latch or lock that makes up for a kerf of its own is drawn again by its numbers with the new one, each part where nesting put it, each with the kerf of the module that cuts it, and the layers to cut and a parameter named `kerf` or `Fuge` that is a number take it too, all as one step that undo takes back. Another module chosen for the cuts, in the settings or on a layer, asks the same once its kerf was measured, as the joints of the boxes made up for that of the one before.

  The press fits of pins and axles in their holes follow, as the check reads the kerf of their group. *Apply to the design* in the inspector of the test, or *Apply the Material's Kerf to the Design* in the search of the commands (Ctrl+K), does the same later.

  A box or a kit whose parts you changed by hand stays as it is, and so does a kit whose numbers don't take the kerf, such as one wider than 1 mm; the question says which. Boxes and kits without a kerf of their own, the kerf tests, the inlays, whose inserts are of another material, and their layers keep theirs.
- **The chat.** `make_material_test` and `make_kerf_test` lay out the same tests; `save_preset` keeps the values of a cell by its id, `update_material` the kerf of the module that cut the test, measured then, and `apply_kerf` brings the design to it. Before the first large cut of a material whose kerf nobody measured yet, where parts fit by it, such as a box, a kit or a press fit, the agent offers a kerf test to cut first; it is only an offer, and the agent goes on where you don't want one.

## A checklist for the first tests

Many functions for the X1, the C1 and the O1 were built on recordings and made-up answers. What hasn't run on a real device yet carries the mark *Experimental* in the window and here. *Test My Devices…* leads you through a test of each on your own devices, one step after the other. It is in the sheet *xTool devices* and in the search of the commands (Ctrl+K, or ⌘K on a Mac).

- **Beside the canvas.** The guide is a panel that leaves the canvas free, so that you see each photo and scan and can click into it. Its words are large enough to read while you stand at the machine. Each step says one thing to do, what to look at, and has a button that runs its command.
- **The order.** First the tests that only look, then those in which a device moves, last those that cut, engrave or print. One piece of plywood serves most tests of the X1, and the parts that it cuts are what the O1 prints on. The blades of the C1 come one after the other, so that you change each once.
- **Nothing moves by itself.** The guide runs the same commands as the buttons of the window, and the same window of Promptline asks before a device moves. A job that cuts, engraves or prints is started by you, in xTool Studio or at the machine. Before each such step the guide says what will happen, to keep the lid closed and to stay beside the machine.
- **Its drawings.** Where a test needs a drawing, such as a label with a cross in its middle or a sheet of stickers, Promptline draws it in a tab of its own. Your own drawings stay as they are.
- **Your answers.** *Works*, *Doesn't Work* or *Skip*, with a line for what you saw and, where you tick it, the photo or the scan of the step. A first step that asks whether you have a tool, such as the hot foil pen, is skipped the same way.
- **At your pace.** Close the panel whenever you like: it goes on where it was, on another day too. A test can be made again at any time, and a result discarded.
- **On the phone.** While a step shows on the computer, a [paired phone](phone.md) shows it as well, with its answers, so that you can answer at the machine. The command itself runs on the computer, where the question before a movement is asked.
- **What it changes.** A test that passed takes the mark *Experimental* away from its function on this computer. One that failed says so there, with the day and what you saw. Where two tests hang on one mark, both have to pass.
- **The results.** They lie in the data of the app beside the settings, in the folder `device-tests`, with the version of Promptline, the date and the firmware of the X1 and the O1; the C1 doesn't say its own. Nothing is sent anywhere. *Copy Report* and *Save Report…* make a report as Markdown for the chat or an issue, without serial numbers, addresses or tokens. The chat reads the results with `read_device_tests`, so you can ask it to look at what failed.

The values of the test files for the blades of the C1 are careful values to start with, not xTool's own; the guide says which one to change where a cut isn't clean.

### X1, with 3 mm plywood on the honeycomb

| Test | What it finds out | What it takes | About |
| --- | --- | --- | --- |
| Photo of the bed | Does Promptline find the material on the photo, and does it tell clamps from it? | A piece of plywood, 3 mm thick. Two light clamps or magnets. | 4 min |
| Live video | Does the video of the X1 come smoothly, and does it lie in the right place? | The plywood. A clock with a second hand, or a phone with a running stopwatch. | 5 min |
| Measure the height | Does the red dot measure the same height as xTool Studio? | The plywood, 3 mm. xTool Studio to compare. | 6 min |
| Low material and an open lid | Does the bed rise for low material, and does the X1 refuse what can't be done? | A card, about 1 mm thick. | 5 min |
| Photo with height | Do the photo and the height come in one go, and does the photo lie right after it? | The plywood, 3 mm. | 4 min |
| Detail photo | Does Promptline join the photos of the close camera without a step? | The plywood, best with a clear grain or a print. | 6 min |
| Place on material | Does a design come onto the material in one go, and does the X1 mark it right there? | The plywood, 3 mm, and a smaller offcut. A ruler. | 10 min |
| Align the camera | Does the camera find the scored crosses and set itself by them? | Five pieces of card, about 1 mm thick and as large as a postcard. | 12 min |
| Offset O1 → X1 | How far off does a print of the O1 lie in the X1? Promptline makes up for it from then on. | A sheet of paper or thin card, A4. The large board of the O1. | 20 min |
| Cut a print of the O1 out on the X1 | Does the X1 find the printed marks and cut right round the print? | White card, about 1 mm, A5. The large board of the O1. | 20 min |
| Cup on the rotary attachment of the X1 | Does the design lie on the cup the right way up, in the right place and in the right size? | The rotary attachment RA3 of the X1. A straight cup of anodised metal that may go wrong, 60 to 90 mm across. Callipers, a strip of paper. | 30 min |
| Engraving in a crystal (UV) | Does xTool Studio take the points of Promptline, and do they lie right in the glass? | The UV module, 5 W. A crystal, 50 × 80 × 50 mm. | 30 min |

### X1, with a cup on the RA3

*Cup on the rotary attachment of the X1* in *Test My Devices…* leads you through the first cup. These are all the points worth a look, the taper, the rollers and the way back from xTool Studio among them. Take a straight cup that may go wrong, 60 to 90 mm across, such as an anodised tumbler, and measure its diameter with a caliper.

1. **The project.** *X1 · Rotary*, both diameters typed, an arrow that points up with an L beside it in the middle of the artboard, an area on the diode, *Open in xTool Studio*. Studio should open in the mode *Chuck* with *RA3 Auto Mode* and *Outer Grip* chosen, and the arrow should point to the left, to the motor.
2. **The model.** Set the RA3 onto its pins, the cup in the jaws with its top at the motor, the lid closed, and press the button that models it in Studio. The diameter that Studio measures should be the one of the caliper within a millimetre, and its lines at 0° and 360° should lie on the edges of what was the artboard.
3. **Where it lies.** In Studio's preview in 3D, the arrow should stand upright on the cup with its point at the rim, not mirrored. Note how far from the jaws it begins, and compare it with the *Y* of the arrow in Promptline: this is the number that Promptline can't know before Studio has measured.
4. **The frame.** *Framing* in Studio first: the red light should go round the place on the front of the cup where the arrow belongs.
5. **The first engraving.** A low power, then the arrow and the L measured with a strip of paper: both as long along the cup and round it as in Promptline, within half a millimetre.
6. **All round.** A line of 0.5 mm height as wide as the artboard: its ends should meet on the back without a step or a gap of more than half a millimetre.
7. **The other end.** *Bottom at the motor*, the cup turned round in the jaws: the arrow should still point at the rim.
8. **A cup that tapers,** its wide end at the motor, with a square of 30 mm near the narrow end: with Studio's image correction on, the square should be square on the cup.
9. **The rollers.** *Rollers* in Promptline, a layer without a module of its own: Studio should open in the mode *Roller* with the diode, and turn a straight cup without a complaint of the CO2.
10. **Back.** Save the project in Studio after it measured the cup and drop it into Promptline: the arrow should stand upright on an artboard as wide as the cup is round.

### C1, with a printed sheet on the 12-inch mat

| Test | What it finds out | What it takes | About |
| --- | --- | --- | --- |
| Last scan of the C1 | Does Promptline fetch the scan that the C1 still has, and does it lie right? | Nothing, where the C1 has scanned before. xTool Studio to compare. | 3 min |
| Outline of a blank on the scan of the C1 | Does the outline on the scan follow the edge exactly? | The scan of the test before, with a card on it. | 2 min |
| Scan the mat | Does Promptline start a scan on the C1, and does it lie right? | The mat, 12 inches. A card, such as a postcard. | 6 min |
| Fine-point blade | Does the blade cut cleanly, with the values that Promptline writes into the file? | Sticker paper, about 14 × 13 cm. The blade stays in the C1 for the next tests. | 10 min |
| Sticker sheet | Does the C1 print and cut stickers without a white rim, in the right order? | Printable sticker paper, A5. Ink in the C1. The fine-point blade. | 15 min |
| Cut out what is drawn | Does Promptline find shapes on the paper, and does the C1 cut right round them? | A sheet of paper. A thick felt pen. The fine-point blade. | 10 min |
| Cut a print of the O1 out on the C1 | Does the C1 find the printed marks and cut right round the print? | Firm card, up to 0.3 mm, A5. The large board of the O1. The fine-point blade. | 20 min |
| Vinyl in two colours | Does the C1 cut each colour by itself, and do both fit together? | Adhesive vinyl in two colours, 13 × 13 cm each. Transfer tape. The fine-point blade. | 25 min |
| Heat transfer vinyl and its template | Is the vinyl cut mirrored, and do the pieces fit into the template? | Heat transfer vinyl, 15 × 15 cm. Baking paper. A cotton cloth. An iron. The fine-point blade. | 35 min |
| Envelope with the pen | Does the C1 write with the pen, press the folds and cut the envelope? | The pen and the embossing tip of the C1. Coloured paper, A4. The fine-point blade. | 15 min |
| Card with gold foil | Does the hot foil pen transfer the foil cleanly? | The hot foil pen, the embossing tip and gold foil. Smooth card, A5. The fine-point blade. | 15 min |
| Deep-point blade | Does the blade cut cleanly, with the values that Promptline writes into the file? | Thick card or magnet sheet, up to 1 mm, about 15 × 9 cm. | 10 min |
| Cutting blade | Does the blade cut cleanly, with the values that Promptline writes into the file? | Greyboard, leather or balsa, about 2 mm, 15 × 9 cm. Tape for the edges. | 20 min |
| Rotary blade | Does the blade cut cleanly, with the values that Promptline writes into the file? | Cotton fabric or thin felt, about 23 × 9 cm. The mat for fabric, if you have it. Ironed fabric lies better. | 10 min |
| Ultrasonic cutter | Does the blade cut cleanly, with the values that Promptline writes into the file? | Felt, craft foam or leather, 2 to 3 mm, about 15 × 9 cm. | 15 min |
| Ultrasonic chop and punch | Does the blade cut cleanly, with the values that Promptline writes into the file? | A newer xTool Studio that offers the chop and the punch for the C1. Felt or leather, 2 to 3 mm. | 10 min |

xTool Studio 1.11 offers no chop and no punch of the ultrasonic cutter for the C1 yet, so the last test waits for a version that does.

### O1, with a card on the small board

| Test | What it finds out | What it takes | About |
| --- | --- | --- | --- |
| The board in the O1 | Does Promptline tell which board lies in the O1? | The small and the large board of the O1. | 2 min |
| Scan the small board | Does Promptline start a scan on the O1, and does it lie right? | The small board of the O1. A card, such as a postcard. | 5 min |
| Scan the large board | Does Promptline join the two strips of the large board right? | The large board of the O1. A long card or a ruler. | 6 min |
| Outline of a blank on the scan of the O1 | Does the outline follow the edge exactly, clear acrylic too? | A coaster or a tag. If you have it: a piece of clear acrylic. | 5 min |
| Print onto cut parts | Does Promptline tell the parts that the X1 cut, and does the O1 print right on them? | Plywood, 3 mm, about 22 × 11 cm. The small board of the O1. The tags of it serve the next tests too. | 25 min |
| Print onto blanks | Does a sign come onto each tag, turned as it lies? | The three tags alike of the test before, or three blanks alike. The small board. | 10 min |
| Jig for blanks | Does the X1 cut a jig that fits, and does the print hit each pocket? | Plywood, 3 mm, about 42 × 11 cm. The tags. Paper. The small board. | 30 min |
| Colour and white on each other | Do two prints lie exactly on each other, and does the white print only where it should? | Clear acrylic, about 8 × 8 cm. The small board of the O1. | 20 min |
| Align to an earlier print | Does Promptline find an earlier print again and print right on it? | The printed acrylic of the test before. Varnish in the O1. | 12 min |
| Cup on the rotary attachment | Does xTool Studio open the cup with the right sizes, and does the print fit all round? | The rotary attachment of the O1. A straight cup or a glass without a handle. A strip of paper, tape, callipers. | 20 min |

## What the first tests decide

- Whether the X1 answers the measurement by the red dot as xTool Studio expects, and whether its height matches the one that xTool Studio shows on the same material.
- Whether the head stops where the detail photo asks, and how well the photos of the close camera meet at their seams.
- Where a design lands along a cup on the RA3 of the X1 and which way up, and by how much Studio's image correction widens it on a cup that tapers.
- Whether the mat lies in the same place in each scan of the C1: one scan has been compared with xTool Studio so far, with a card on it, and none of a mat of 24 inches.
- Whether the last scan stays on each device after a restart.
- Whether the O1 and the C1 answer *Start scan* as they answered xTool Studio in its logs: the O1's events of each move and measurement and its report of its mode, the C1's answer to `Scan` and the result of a scan that failed.
- Whether the O1's scan outlines cut plywood and acrylic closely enough for the series on its board: how well the parts that the X1 cut match their designs, and whether the corner stop puts a jig where the scan sees it.
- Whether xTool Studio runs the kiss cuts of a sticker sheet first, as the first layer of its project, and how deep a half and a full cut of the C1 go into sticker paper: none has been cut yet.
