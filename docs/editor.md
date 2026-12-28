---
description: "Working by hand in Promptline: the window, selecting, drawing and arranging, layers and materials, templates and recipes, tabs, the history with its checkpoints, what happens after a crash, and every keyboard shortcut."
---

# Working by hand

The chat draws, and you can do all of it by hand as well, before, after or while the agent works. Every step of either lands in the same history, so undo takes back what the agent did as it does what you did.

New here? [Your first project](first-project.md) goes through it once, from an empty tab to xTool Studio.

## The window

- **The title bar** holds the menu, undo and redo, *Open in xTool Studio*, the device that the drawing is set up for, and the phone at the left. In a small window, *Open in xTool Studio* is a paper plane without its words. The tabs of your projects are in the middle. At the right are the search of the commands, the zoom, the settings and the button that hides the sidebar.
- **The tools** float at the left: select, pen, rectangle, ellipse, text, measure, hand, and the **+**.
- **The sidebar** at the right has five panels, each with its name under its icon: *Chat*, *Layers*, *Inspector*, *History* and *Features*. Drag its edge to make it wider.
- **The status bar** at the bottom shows where the pointer is in mm, the zoom, the grid, the views, [the check for the machine](check-and-chat.md), which says *Ready* or how much there is to check, and the plates of the drawing.
- **The artboard** in the middle is the working area of your machine, in millimetres. The rulers count from its top left corner. With nothing selected, the inspector lists its machine and its material, its size, how long the laser runs and what the job costs, in the currency of the settings.
- **The settings** (Ctrl+, or ⌘,) list their groups at the left, and the field above them finds a setting by its words. *Size of words and buttons* makes the window larger, up to 150 %, or a little smaller; the drawing keeps its own zoom.

## Find any command

Ctrl+K, or ⌘K on a Mac, or the magnifier in the title bar, opens a search over every command: those of the menus, the +, the inspector and the context menu, by their names in English or German or by another word, such as *QR*, *Stamp* or *depth map*. It lists what runs on the selection, the commands used last first. Enter runs the first one. What names no command goes to the chat.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/palette.dark.png">
  <img src="images/screenshots/palette.png" alt="The search of commands over the sample project: for the word material, six commands of four groups, and the question to the chat." width="1280">
</picture>

*Quote…*, *Turn the Model in 3D* and *Assemble in 3D* have no button in the window: they are in this search and in the chat.

## Select, move and size

- **Select** with a click; Shift adds or takes away. A drag on the empty canvas selects all that its rectangle touches: a shape by its line, or by its area where it is filled, so that a drag inside a frame takes what lies in it and leaves the frame. A group is selected as a whole. With the canvas in focus, Tab goes from object to object, and F6 past all of them to the next part of the window: the sidebar, the status bar, the title bar, the tools and back, Shift+F6 the other way round.
- **Move** with a drag. Lines show what an object lines up with, the edges and the middle of its plate among them, and the distance shows beside it, to the next object or the edge of the plate. Type a number while you drag, and Enter moves it exactly that far.
- **Scale and turn** by the handles of the selection. Shift keeps the proportions or turns by 15°, Alt scales from the middle. Something small on the screen has handles at its corners alone, which leave it in sight: zoom in for the others.
- **Exact values** go into the inspector: X, Y, W, H and the angle, in mm and degrees. The chain between W and H keeps the proportions. A number can be a sum, such as `90/2 + 5`, and a length one of cm or inches, such as `9 cm` or `3/8 in`. The place, the size, the corners and the stroke of an object, and the numbers of a [parametric shape](parametric.md#parametric-shapes-and-parts), also take a [formula](parametric.md) that starts with `=` and follows its parameters. A value that a field can't take stays there in red, and the line below it says why. Of several objects, the inspector changes the fill, the stroke and its width at once, and says *Mixed* where they differ. Several texts also take one size of font in one step, and several rectangles one radius of their corners.
- **What the machine does with it** is the first row of the inspector: *Laser: Engrave*, *Score* or *Cut*. Another choice moves the selection onto the layer that does it, or onto a new one, and turns a bare outline red where it is cut. The line below says the power and the speed of that layer and leads to it, or asks for a material where none gives them yet.
- **Locked.** A click on something locked says so, with a button that unlocks it.
- **Nudge** with the arrow keys, 1 mm a press and 10 mm with Shift, unless you change it in the settings.
- **Alike.** *Select Same Colours* and *Select Same Process* in the context menu select everything like the selection. *Copy Style* and *Paste Style* carry the look over.

## Draw

A tool puts what you draw onto the top layer that isn't locked. Where all are locked, a note at the lower edge of the canvas says so and unlocks one. The same note says why the drawing didn't take a step.

- **Rectangle and ellipse:** drag. Shift makes a square or a circle, Alt starts from the middle.
- **Pen:** a click sets a corner, a drag a smooth point with its handles. A click on the first point closes the path; Enter, Escape or a double click ends an open one. Shift keeps a line at 0, 45 or 90°, and Backspace takes the last point away.
- **Text:** click where it should stand and type. Escape, Enter or a click elsewhere keeps the words. A double click on a text gives them to type over. The inspector has the font, the size or the height of the capitals, the spacing, and under *More… → Shape* the bend of a text.
- **Fonts.** Inter, the fonts of your computer, those that come several in one file (`.ttc`) among them, such as Helvetica Neue, Cambria and Microsoft YaHei, a font file of your own, and single-line fonts, which the laser follows once instead of round each letter.
- **Points:** a double click on a shape, or *Edit Points* in its context menu, shows its points. Drag a point or a handle; Alt moves one handle alone. A double click makes a corner a curve or a curve a corner, or adds a point on a line. Delete takes a point away, Escape ends it.
- **Measure:** drag from one point to another, and the status bar says the distance and the angle. *Add Dimensions* in the inspector draws the width and the height of the selection as lines that no export takes.

## Add parts

The **+** of the tools opens a menu with a search field. A click puts the part onto the canvas, or opens a small sheet of its numbers first.

| Group | What it adds |
| --- | --- |
| Shapes | polygon, star, tag, coaster |
| Codes & text | QR code, barcode or DataMatrix, cake topper |
| Construction | box with finger joints; hinge, latch or lock; living hinge, jigsaw puzzle, gear, dovetail joint, T-slot, slot; [a 3D model in flat parts](3d.md#a-3d-model-in-flat-parts) |
| Cards & paper | greeting card, envelope, folding box, [papercraft](xtool-devices.md#papercraft-from-3d) |
| Tests | [material test and kerf test](xtool-devices.md#material-tests), registration marks, alignment marks |
| Insert | icon, my templates, [a picture round a cup](pictures.md#all-the-way-round-a-cup), import a picture |

What is there to be cut out, such as a coaster, a gear or the panels of a box, comes onto the layer that cuts, so that its power and speed hold for it.

Most of them keep the numbers they are drawn from: the inspector changes them, and the outline follows ([Parametric design](parametric.md#parametric-shapes-and-parts)).

- **Icons** are those of Lucide, free under the ISC licence. A word in English or German, such as *Herz*, finds them.
- **Codes.** A QR code says a text, a web address, a Wi-Fi network that a phone joins, or a contact. Its dark fields are merged into few closed outlines, so that the laser leaves no seam between them. A code stays editable: a double click opens its sheet again. *Inverted* is for slate and anodised aluminium, which the laser makes lighter.
- **Text.** Press `T` and click where it goes. A new text is as high as it reads at the zoom that you look from, 25 mm on the whole bed and a few on a tag seen from near, and fits the shape that you click into; the inspector changes its size.
- **Files.** *Import…* in the menu, a drop onto the window or a paste, also of files copied in Explorer or the Finder, brings in SVG, DXF, PDF and Illustrator files, pictures, and projects of xTool Studio (`.xs`) and xTool Creative Space (`.xcs`). What came in is selected. A photo or a screenshot, whose file knows no size on paper, comes in the middle of the plate and as large as it engraves sharply, 254 pixels to the inch, but no larger than the plate; a scan keeps the size of its sheet, and a small picture its own. [The concept](concept.md#fabrication) says what comes in how.

### What is cut, scored and engraved

An SVG or a DXF comes in ready for the laser: each kind of shape lies on a layer of its own that cuts, scores or engraves it, as the file says it. A card over the canvas shows what Promptline chose. Change a line there where it is wrong, or later in the layers panel; a click on a name selects those shapes, `F6` leads to the card, and a press on the canvas closes it. Power and speed come from the material, never from the file.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/import.dark.png">
  <img src="images/screenshots/import.png" alt="A lamp shade that just came in: the card says that its red lines are cut, its blue and its dashed ones scored and its star engraved, each with a list to change it." width="1280">
</picture>

| In the file | The laser |
| --- | --- |
| a layer named for it in English or German, such as *Cut*, *Fold*, *Engrave* or *Guides* | does what the name says, and nothing with guides, dimensions and notes |
| red lines | cuts them |
| blue lines | scores them |
| dashed lines | scores them, as they are mostly folds |
| filled areas | engraves them, one dark colour as an area, several as a picture in greys |
| lines much wider than the thinnest, or like those round the areas | engraves them with the areas |
| other lines | cuts the only colour of the file, or black, and scores the others; beside red, all others are scored |
| shapes without a line and an area, centre lines of CAD | nothing |

- **Other programs.** The layers of Inkscape and Illustrator count by their names, a drawing of Boxes.py by the colours that it documents, and an SVG that Promptline exported by the processes that it had.
- **DXF.** Each layer of the file is a layer here, and each block that it inserts a group with the name of the block, so that a bolt pattern moves as one. A file with more than 24 kinds of layers comes in by its colours alone.
- **Other machines.** For the O1, all of it is printed unless a layer is named for the laser. For the C1, each colour is cut on a layer of its own, as from a sheet of its own.
- **In the chat,** `import_svg` with `as_in_file` does the same, and the agent tells you what it chose. A PDF comes in by its colours, without a process.

## Arrange

The inspector shows the few buttons that a selection needs most. *More…* holds the rest by task: *Make*, *Arrange*, *Shape*, *Picture* and *Laser*. It stays open or closed as you left it.

- **Align and distribute** two or more objects, or one on the artboard.
- **Nest on the artboard** packs the selection by the real shapes of its parts, onto as many [plates](xtool-devices.md#several-plates) as they need. *Turn parts* lets them turn by the degree; without it they only turn half round, which keeps the grain of the wood. *Gap* is the space between the parts, 2 mm to start with, and *Margin* that to the edges, 3 mm; Promptline keeps both as typed until it closes. The parts lie twice the kerf of their layer apart at least, however small the gap: the laser burns a kerf away beside each part, and the inspector says so where you type less. What lies on a part goes with it, grouped or not: its holes, the text on it, the print inside the outline of a sticker.
- **Repeat** as a grid or in a circle, and place as many more copies as fit the free material.
- **Order.** *Bring to Front*, *Bring Forward*, *Send Backward* and *Send to Back* move an object within its layer.
- **Follow.** *Follow a side* keeps an object on a side of a path, *Centre on an object* on the middle of another ([Parametric design](parametric.md#objects-that-follow-a-side)).
- **A series.** *Series of Names…* makes the design once for each name of a list; *Lay Out a List on Plates…* in the menu takes a table with quantities and saves a file for each plate.

## Change shapes

- **Combine** two or more: *Unite*, *Subtract*, *Intersect*, *Exclude*.
- **Offset** draws a line at a distance outside or inside, *Round corners* rounds by a radius, between straight sides and curves, and *Outline stroke* turns a line into the area that it covers.
- **Letters.** *Join* welds a name into one piece to cut, *Bridges* holds the middle of an O as a stencil needs it. *Fit text* makes a text as large as it fits into a closed shape.
- **Paths.** The context menu has *Join Paths*, *Break Apart*, *Fill Holes*, *Clean Up Paths*, which takes away lines that lie on others, and *Smooth Paths*.
- **Make something of it:** *As Stamp…*, *Inlay…*, *Sticker*, *Weeding…*, *Vinyl…* and more under *More… → Make* ([Cutting on the C1](xtool-devices.md#cutting-on-the-c1)).
- **Pictures** have a page of their own: [Pictures](pictures.md).

## Layers and materials

A layer says what the machine does with its objects: *Cut*, *Score*, *Engrave*, engrave in raster, *Print & cut*, or nothing (*—*), such as for helpers. The panel *Layers* shows them from the top, each as a card with a bar in the colour of its process.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/look.dark.png">
  <img src="images/screenshots/look.png" alt="The panel Layers beside the material preview: the material at the top, and each layer with its process, its preset and its power, speed and passes." width="1280">
</picture>

- **The material** at the top of the panel sets the power, the speed and the passes of every layer. The start page of each new drawing asks for it as well, *What lies in the laser?*, and so does the welcome of the first start. *Edit Materials…* opens the library, where you add your own. The previews show your own as its name says, such as *Slate round*, *Oak 4 mm* or *Black acrylic*: stones, metals, plastics, leather, card and common woods, in English and German.
- **Presets.** A layer has a menu of presets, such as *Standard* and your own *Dark*. *Save as Preset…* keeps the values that work.
- **Handle a layer.** The eye hides it, the lock keeps it from changes, a double click on its name renames it, and a drag moves it. A hidden layer stays out of the export. A right click has *Select Its Objects*, *Duplicate Layer* and *Merge Down*.
- **Objects in the panel.** One without a name of its own shows its words or what it is, such as *Rectangle 2*. One that the machine treats otherwise than its layer says so beside its name. A click selects one, and so do the arrow keys, with Shift several; F2 names it, and Tab goes on to its buttons. A drag moves it above another, into a group or onto another layer.
- **Order the cuts.** With nothing selected, the inspector has *Order the Cuts*: the holes of a part before the part, and from each to the nearest next.
- **Helpers.** *Helper* under *More… → Laser* makes an object a line to draw by, which nothing exports, cuts or checks. *Keep area free* makes it a place where nesting lays no part ([areas kept free](check-and-chat.md#areas-kept-free)).

## See it right

The buttons of the status bar switch the views; the same are in the context menu of the empty canvas.

- **Zoom.** Ctrl with the wheel zooms about the pointer, the wheel alone moves the view, and so does a drag with the middle button or with Space held. The percent in the status bar is a field: type a number, or open its list to fit the artboard, with the plates or the drafts beside it, or the selection.
- **Grid and snapping.** The grid follows the zoom unless you set its spacing. With snapping on, the pointer catches corners, points and middles of other objects first, then the grid.
- **Guides.** Drag one out of a ruler; objects snap to it. Drag it back into the ruler to remove it.
- **Outline View** shows every shape as a thin line, as the laser follows it.
- **Material Preview** shows the design as it comes off the bed, in the colour and the grain of its material: an engraved area burnt whatever its colour, a line without an area as thin as the beam, a picture as deep as it is dark, light on slate and acrylic, and what the O1 prints in its own colours. *Save the Material Preview…* in the context menu keeps it as a picture.

## Templates and recipes

- **A template** is a design to use again in any project, such as a door sign. *My Templates…* in the + menu keeps the selection, or the whole drawing, under a name. A text that says `{Name}` and a parameter that is a number become its fields, which you fill in when you put it in; it comes as a group of its name, in one step. The pencil renames a template. The bin deletes it for good, and saving under a name that a template has already replaces that one; both ask first.
- **A name drawn into the design** can change too, such as that of a family in a round sign, without a font: [the name in a design](pictures.md#another-name-in-a-design) says how. A template asks for it as the field *Name*.
- **A recipe** is a message to the chat to send again, such as *a name plate of oak for {Name}*. The bookmark on a message of yours keeps it under a name, with the messages after it where you tick that. The words in braces are asked for each time. Your recipes wait on the start page, in the search of the commands, and on the phone.

## Your blanks

A blank is what you buy ready to be decorated: a tumbler, a wine glass, a block of crystal, a slate, an acrylic light with its base, a canvas. You measure it once, and from then on one click makes a drawing for it. *My Blanks…* in the menu and in the search of the commands (Ctrl+K, or ⌘K on a Mac) shows them, and so do the start page and the inspector of the artboard.

- **Keep one.** *New blank…* asks for its name, its kind and its measures: the diameters and the height of a cup, the three sides of a crystal, where the usual sizes fill in with a click, or the width, height, thickness and corner radius of a flat piece. *Keep this drawing's…* takes what the drawing is set to. A flat piece of another shape takes its outline *From the selection*, such as one that was traced from a scan.
- **Where it takes print.** Margins at each edge, such as 12 mm below the rim of a glass, or an outline of its own from the selection. The canvas shows it as a dashed line. What reaches beyond is a finding of [the check](check-and-chat.md#findings-with-their-places), with its place.
- **Take one.** A click on it lays this drawing onto it, or a new one, whichever is chosen below: the artboard gets its size and a machine that takes it, with its material and the values of the layers for that. This is one step, and one undo takes it back. What you drew stays where it is. A further plate of the same size is one more of the blank.
- **What it costs.** With its price, the price in the inspector and [the quote](xtool-devices.md#a-quote-for-a-job) reckon with whole blanks instead of the area of the parts.
- **Where it came from.** *Buying and note* keeps the supplier, the article number, a link, a note and a small photo. The link opens in your browser once you click *Open*, and only an address that begins with `https://`.
- **In the chat.** *Take my blank Wine glass 350 ml* and *What blanks do I have?* run at once on your computer. Send the page of a catalog, and the agent fills in a blank for each row that you want and asks for what the page doesn't say.

The project keeps what it needs of the blank, so that it opens the same on another computer and after you deleted the blank. Another size of the artboard, or *Leave the blank* in the inspector, ends it.

## Your stock

*Stock…* in the menu and in the search of the commands is the list of what lies on your shelves: the sheets of each material, how many of [your blanks](#your-blanks) are there, and the offcuts that jobs left. It holds for every project.

- **Enter what is there.** *Add* takes a sheet with its material, its size, how many there are and what one cost; the number of a blank; or an offcut. An offcut takes its outline from the photo of the bed or the scan under the drawing, from what the drawing leaves of its sheet, or from the selection, and is a rectangle by its width and height else. Say where it lies, such as *Shelf 2*. A new number by hand is a click on **+** or **−**.
- **Buy in time.** Give a sheet or a blank its lowest number. What is below it stands above the list, and *Copy the list* takes it into an order, with the supplier and the article number of a blank.
- **Does it fit an offcut?** Promptline tries the offcuts of the right material and thickness that are large enough, the smallest first, by [the nesting](xtool-devices.md#several-plates) that lays parts anyway, round the holes of earlier jobs too, and shows up to three that take all parts, with the parts on them. Parts keep the direction of the grain on wood, all of them together turned a quarter where that helps, and turn by the degree on acrylic, card and other materials without a grain. Where no offcut takes them all, it says so and offers a sheet.
- **Take one.** *Take* lays the outline of the offcut under the drawing as its material, or makes the artboard of the sheet, and nests the parts there, 3 mm from the edges. This is one step, and one undo takes it back. *Leave it* in the inspector ends it, and so does another material.
- **Book it out.** Once the job is made, *Book out…* shows first what would change: one sheet less for each plate, the offcut that is used up, or the blanks, and what is left, drawn with its holes. Change what isn't so, such as a sheet that you spoiled, choose whether the rest goes back whole, cut off square or not at all, and press *Book Out*. Nothing is booked by itself. Each record keeps its last 20 bookings, with what they were for.
- **What it costs.** A drawing on a sheet or an offcut takes its price in the inspector and in [the quote](xtool-devices.md#a-quote-for-a-job). An offcut is worth its share of the sheet that it came from.
- **In the chat.** *What is left in stock?*, *What do I have to buy again?* and *Does this fit an offcut?* are answered at once on your computer. The agent books a job out only after it told you what would change and you said yes.

[An order](orders.md#from-the-enquiry-to-the-parcel) that you set to *Done* offers its booking by itself, once. Of a job without an order, Promptline doesn't know whether it was booked out before, so book each one once.

## Projects, tabs and files

- **Tabs.** Each project has a tab in the title bar; a dot marks one with changes that aren't saved. Ctrl+Tab goes to the next, though not under an open sheet, which works on the drawing behind it. A right click has *Close Other Tabs* and *Duplicate Tab*, and *Reopen Closed Tab* brings one back.
- **One file.** *Save* writes a `.promptline`, which holds the drawing, its pictures and its chats. A double click opens it.
- **One tab for a file.** A project that is open already shows in its tab, with its changes, however you open it again. Where its file was changed elsewhere since, such as on another computer through a synced folder, *Save* asks first: under another name, over it, or not at all.
- **Earlier versions.** *Save* also keeps what it wrote in the data of Promptline on this computer, and what lay in the file before where another computer or an older Promptline wrote it. *Earlier Versions* in the menu *File* lists them by day and time. One opens in a tab of its own, without a file, so that the project stays as it is until you save over it. The last five saves all stay, of older ones the last of each hour and then of each day, up to 1 GB for all projects together. They go once you haven't saved the project for a month. Where a project no longer opens, Promptline offers the last version.
- **After a crash.** Promptline keeps a copy of changes that aren't saved every two minutes, and as Windows signs you out or shuts down. If it closed without saving, as after a crash or a power cut, the next start asks *Restore the changes that weren't saved?* and opens the copy without a file, for you to save where you want.
- **Hand over.** *Open in xTool Studio* opens the plate that you see. *Save xTool Files…* writes a file for each plate, and *Export…* an SVG, a DXF or a PNG.

## The history

The panel *History* lists every step, the newest at the top, with who made it: you, or the agent.

- **Go back or forward** with a click on a step. The steps after it stay, paler, until you make a new one.
- **Checkpoints.** *Keep a checkpoint* keeps the drawing as it is now under a name, such as before you try something. A click on it brings that drawing back as one step, which undo takes back again. A project keeps the last 30 until you close Promptline; they aren't in the file.
- **An answer of the agent** has its own way back: *Undo This Answer's Changes* under it takes all its steps back at once.

A project opened again starts a new history.

## Keyboard shortcuts

F1, or ? outside a field, shows them in the app.

### File

| What it does | Windows, Linux | macOS |
| --- | --- | --- |
| New | Ctrl+N | ⌘N |
| Open… | Ctrl+O | ⌘O |
| Save | Ctrl+S | ⌘S |
| Save As… | Ctrl+Shift+S | ⇧⌘S |
| Import… | Ctrl+I | ⌘I |
| Export… | Ctrl+E | ⌘E |

### Edit

| What it does | Windows, Linux | macOS |
| --- | --- | --- |
| Undo | Ctrl+Z | ⌘Z |
| Redo | Ctrl+Shift+Z | ⇧⌘Z |
| Cut | Ctrl+X | ⌘X |
| Copy | Ctrl+C | ⌘C |
| Paste | Ctrl+V | ⌘V |
| Duplicate | Ctrl+D | ⌘D |
| Delete | Delete | ⌫ |
| Select All | Ctrl+A | ⌘A |
| Group | Ctrl+G | ⌘G |
| Ungroup | Ctrl+Shift+G | ⇧⌘G |
| Bring to Front | Ctrl+Shift+] | ⇧⌘] |
| Bring Forward | Ctrl+] | ⌘] |
| Send Backward | Ctrl+[ | ⌘[ |
| Send to Back | Ctrl+Shift+[ | ⇧⌘[ |
| Nudge the selection | ← ↑ → ↓ | ← ↑ → ↓ |
| Nudge it further | Shift+← ↑ → ↓ | ⇧← ↑ → ↓ |
| Cancel, or clear the selection | Esc | esc |

A keyboard without a key for `[` and `]`, such as a German one, has Ctrl+Page Up and Ctrl+Page Down in their place, with Shift all the way to the front and to the back.

### Fields

| What it does | Windows, Linux | macOS |
| --- | --- | --- |
| Step a number by 1 | ↑ ↓ | ↑ ↓ |
| Step a number by 10 | Shift+↑ ↓ | ⇧↑ ↓ |
| Step a number by 0.1 | Alt+↑ ↓ | ⌥↑ ↓ |
| Begin a formula, which lists the parameters | = | = |
| Take the value, so that the next undo takes it back | Enter | Enter |
| Give up choosing a side, a curve or an object | Esc | esc |

### Tools

| What it does | Windows, Linux | macOS |
| --- | --- | --- |
| Select | V | V |
| Pen | P | P |
| Rectangle | R | R |
| Ellipse | E | E |
| Text | T | T |
| Measure | M | M |
| Hand | H | H |

### View

| What it does | Windows, Linux | macOS |
| --- | --- | --- |
| Fit the Artboard | Shift+1 | ⇧1 |
| Zoom to Selection | Shift+2 | ⇧2 |
| Zoom in | Ctrl+= | ⌘= |
| Zoom out | Ctrl+- | ⌘- |
| Zoom | Ctrl+Wheel | ⌘Wheel |
| Pan | Middle button | Middle button |
| Pan | Space + drag | Space + drag |
| Find a command | Ctrl+K | ⌘K |
| Go to the next part of the window | F6 | F6 |
| Go to the previous part of the window | Shift+F6 | ⇧F6 |
| Keyboard Shortcuts | F1 | F1 |

### Tabs and more

| What it does | Windows, Linux | macOS |
| --- | --- | --- |
| Join Paths | Ctrl+J | ⌘J |
| Paste in Place | Ctrl+Shift+V | ⇧⌘V |
| Actual Size | Shift+0 | ⇧0 |
| New Tab | Ctrl+T | ⌘T |
| Close Tab | Ctrl+W | ⌘W |
| Reopen Closed Tab | Ctrl+Shift+T | ⇧⌘T |
| Next Tab | Ctrl+Tab | ⌃Tab |
| Previous Tab | Ctrl+Shift+Tab | ⌃⇧Tab |
| Search the Chat | Ctrl+F | ⌘F |
| Dictate a Message | Ctrl+Shift+D | ⇧⌘D |
| Settings… | Ctrl+, | ⌘, |
