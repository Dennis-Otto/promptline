# Changelog

All notable changes, by release. Each pull request that changes something for
users describes it in a file of its own in `changelog.d/`, or under Unreleased. The
release bot makes that text the section of the next release, or lists the pull
requests when there is none.

## Unreleased

## [1.55.1](https://github.com/Dennis-Otto/promptline/compare/v1.55.0...v1.55.1) (2027-01-02)

### Bug fixes

- The results of one job always stand in the order in which its works ran, also where a quick computer keeps them within the same millisecond.

## [1.55.0](https://github.com/Dennis-Otto/promptline/compare/v1.54.0...v1.55.0) (2026-12-28)

### Features

- **The same library on every computer.** Materials with their values, templates, recipes and prices stay the same on all of your computers, through a folder of your Nextcloud, OneDrive or iCloud that you choose once on each, in the settings under *On several computers*. Everything goes on without the network, and where two computers changed the same thing, the other version is kept for you to take back. Keys, sign-ins and how the window looks stay on each computer ([one library on every computer](https://dennis-otto.github.io/promptline/library/)).
- **Names from a list.** Give a design with a marked name a list, typed, pasted from a table or read from a CSV with quantities: the picture model draws each name into the same design, one after the other while you work on. The sheet says first how many pictures and how long it takes. Then you read the names side by side, take another draft or have one drawn again, and lay all pieces onto as many plates as they need, or take them to an order. A name that was drawn once costs nothing the next time. In the chat: *Make this for Anna, Ben and Clara*.
- **A list of names goes on where it stopped,** such as at the limit of your ChatGPT plan, which the chat now names as the reason when no picture came.
- **Your orders in one place.** *Orders…* keeps who wants what by when, for how much and whether it is paid, with the project one click away. What is late or due soon stands on top, and a search and a filter find the rest. A new order takes its title, its picture and its price from the drawing that is open.
- **Which file really ran.** For each order, Promptline notes every file that you open in xTool Studio or save for it, with its device, its material and the values of each layer. *That Ran* right after it is one click, and *Do It Again* opens exactly that file next year, or says honestly that it was changed or is gone.
- **Ask the chat for your orders.** *Which orders are open?* and *That ran* are answered at once on your computer. The agent creates and changes orders and makes one again; how to reach a customer goes to it only where your request needs it.
- **How did it come out?** After a job, say in a click whether the cut was through and the engraving too light, good or too dark. Promptline suggests the values for next time, a small step by plain rules, and the material takes them only once you say *Next Time Like This*. The drawing takes them too where you want.
- **Values that are proven.** Each material shows how jobs on it came out, with photos and notes, and which values were good last. The agent of the chat prefers them, and *The engraving is too dark* or *Not through* right after a job is answered on your computer.
- *Prepare an Order…* is called *Lay Out a List on Plates…* now, which is what it does.
- *My Blanks…* keeps what you buy ready to be decorated, such as tumblers, glasses, crystals, slates and acrylic lights with a base: measure one once, with the area that takes print, its machines, its material and its price, and take it for a drawing with one click, from the menu, the start page, the inspector or the chat. The canvas shows where it takes print, the check finds what reaches beyond, and the price counts whole blanks.
- *Stock…* keeps the sheets, the blanks and the offcuts that you have, with where they lie and the lowest number below which it says what to buy again. *Does it fit an offcut?* finds the smallest offcuts that take all parts of the drawing by their real outlines, and lays the parts onto the one that you take. Once a job is made, *Book out…* shows what would change and then takes the sheet, the offcut or the blanks out of the stock and puts what is left back as an offcut. The chat answers *What is left in stock?* and *Does this fit an offcut?* at once, and the quote reckons with what the sheet cost.
- **Product pictures of everything you sell.** *Product Picture…* in the menu, or the words *Mach ein Produktbild* in the chat, now show more than boxes: a mug with its handle, a tumbler, a bottle, a glass or a wine glass with your design round it, a crystal with its points glowing inside, a canvas or an aluminium picture on the wall, a sign, a tag or a coaster as it is cut, and a night light of clear acrylic, on in a dark room or off by day. What you mirrored to engrave clear acrylic from behind shows its front. Promptline sees from your drawing what it becomes, and you choose the colour, the side, the background, the light and the format. A turn as a GIF or a video works for all of them. No AI model draws them, so nothing of your plan is used.
- **A preview that your customer approves.** *Preview to Approve…*, or *Mach eine Vorschau zur Freigabe* in the chat, makes one page before you produce: the product picture, every name on it spelled out to check, the size, the material and how it is made in plain words, the quantity, and a line for the date and the signature. A price, a day and a note stand on it only where you want them. In English or German, as a PDF or as a picture for a messenger. A name that is still open, such as `{Name}`, is pointed out before you send it.
- The name and the logo of your workshop, under *Workshop* in the settings, stand at the top of that page and of a quote.
- **From the enquiry to the parcel.** An open order leads on to *Preview to Approve…*, with its customer, its pieces, its price and its day filled in already, and to *Product Picture…*. Set to *Done*, it offers once to book what it took out of the stock, for you to look at first. A blank of yours, such as a wine glass or an aluminium picture, shows as itself in both.
- **An agent deletes nothing of yours without asking.** Before an order, a result, a blank, a record of the stock or a material of your own goes for good, Promptline asks you in a window.

### Bug fixes

- On a computer without 3D graphics, *Product Picture…* and *Preview to Approve…* say why they show nothing in one clean sentence, without a second full stop.
- A recipe saved when there are 100 already no longer throws the oldest one away without a word: Promptline says that there are too many.
- With more tabs than fit, the open one stays in view when you make the window narrower.
- A question such as *Soll ich das spiegeln* or *Is this mirrored* no longer mirrors the drawing, and *Ändere den Namen in Großbuchstaben* no longer draws that word as the name: the agent answers both.

## [1.54.0](https://github.com/Dennis-Otto/promptline/compare/v1.53.0...v1.54.0) (2026-12-27)

### Features

- **100 mm wide is the motif, not its empty rim.** Where you remove a background, cut an object out, import a logo with a clear background or have the chat place one, the clear rim goes and the motif stays exactly where it was. Size, *centred* and the room on the plate go by what you see. Pictures round a cup, depth maps, prints on top of each other and pictures that something else goes by keep their frame.
- **"I need it mirrored" is done at once.** The chat mirrors what you selected, or all that shows on the plate, on your computer and without the agent. Where letters are engraved on acrylic or glass, a button over the chat offers it for an engraving from behind.
- **A photo over the whole canvas.** The chat lays a picture over the material, a plate or a shape from edge to edge in one step, and cuts it anew where you say *cut it at the top, not at the bottom*.
- **Nesting a whole sheet as one.** Ask the chat to lay a test sheet of loose pieces onto an offcut as it is: it keeps its layout and finds the place that fits.
- Dictate to the chat: click the microphone beside *Send* or press *Ctrl+Shift+D*, speak, and *Enter* puts your words into the message, for you to read and send. Whisper writes them down on your computer, in German and English, and nothing you say is kept or sent. Promptline downloads it once and asks you first.
- **No job without power and speed by accident:** where no material is chosen, *Open in xTool Studio* and *Save xTool Files…* name the layers that have no values and ask first. xTool Studio started there with 1 % at 20 mm/s without a word. *Open All the Same* goes on where you set the values in xTool Studio.
- **One deleted material comes back alone:** the window of the materials lists what you deleted of Promptline's, and a click brings it back with everything else as you set it. Only *Restore Defaults* did, which reset all of Promptline's materials.
- **What is no clamp goes away by a word:** tell the agent that a holder found on the photo is none, such as the edge of the board, and it takes it away with the area round it.
- Change the name in a finished design, such as a family's sign to cut, and keep everything else as it is. *Name in the Design…* marks where the name stands; another one is drawn there in the same look by the picture model, traced and put into the design by itself. No font has to match.
- A template of such a design asks for the name: in *My Templates*, on the phone and in the chat, as with *Nimm die Vorlage Familienschild mit dem Namen Muster*. *Ändere den Namen in Muster* does the same for the design on the canvas, without the chat's agent.
- *Picture Round a Cup…* makes a picture that goes all the way round a cup, a glass or a tumbler, and nobody sees where it begins. Type the size of your cup and what the picture shows: Promptline works out its shape, joins its ends, shows it on the cup in 3D and says honestly whether the join can still be seen. It joins the ends of a picture that you have as well, here on your computer, and keeps a handle free. The chat does the same: ask for *a picture all round the glass*.
- The print can end in a flowing outline at the top and at the bottom, without a hard edge.
- The check says where the ends of such a picture no longer meet, as after a change of its size or of the cup, and by how many mm.
- Turn a picture into vectors with one click in the chat: attach it, or take one that the chat made, and press *Turn into vectors* or *Vectors for cutting*. Words such as *Mach daraus einen Vektor, 290 mm breit* do the same. It takes a second or two on your computer and nothing of your plan.
- Vectors follow the picture much closer, and circles and straight lines come out exact: a ring that the picture shows a little oval becomes a true circle of one width, while letters keep their own curves. *Make Circles and Lines Exact* in the menu does it for any path.
- *Round Corners* rounds the corners between curves too, such as the pointed inner tips of a lettering, all of them at once.
- *In xTool Studio öffnen* and *Open it in xTool Studio* in the chat open the drawing at once, without the agent and its quota.

### Bug fixes

- Where the chat turns a part of an assembled piece round, it now hears which texts on it read from behind afterwards, so that it can turn them back at once.
- Round parts with holding tabs go to xTool Studio as curves, not as hundreds of short lines, so their circles are exact and the project stays small.
- Nesting no longer takes a material test, a jig, a folding box, vinyl with its weeding lines or an engraved word apart where it is the only group you nest, and moves a group whole where you named only a piece of it.
- *Compare Raster Methods…* in a German window names the material in German, also where the chat chose it. It said *Birch plywood 3 mm*.
- **Clamps kept free stay kept free.** Where the areas of two clamps overlapped, or a clamp lay at an angle, the chat found it open again, laid a second area over it and refused to open the job. A job now waits only for a clamp that one of its parts comes too near to.
- **The frame of the bed is no row of clamps.** In bright light, Promptline took it for two dozen of them.
- **Clear acrylic is no finding.** No camera sees the sheet, so each part on it was reported as off the material, after each change again. A print without a margin that covers a whole piece is none either.
- **Where you said that the material lies stays with the next photo** of the same material.
- **The agent leaves alone what you took back:** it hears with your next message what you undid, brought back or changed by hand, and doesn't draw it again.
- **Long chats use far less of your limit.** Each step of the agent reads the whole chat again; after an evening, a single *Open in xTool Studio* read almost five million tokens. The agent now sums the chat up at 200,000 tokens and goes on, for Claude Code and Codex.
- **Traced letterings and circles go to xTool Studio as curves,** not as thousands of short lines. The outlines of a traced sign took fourteen times the room.
- **A part that lies in another is named with it,** as in *Back: 12 mm of its fingers and edges lie inside Lid*. The check of the 3D model and the assembly guide named only the first.
- Where xTool Studio opened nothing, as you cancelled the question where to save, the agent says so. It guessed.
- *Remove the background* over the field of the chat runs on your computer, as it was meant to. It went to the agent and cost part of your plan.
- A sign or a letter on a clear background is traced at its edge. Its faint halo came along, so that every shape was a little too thick.

## [1.53.0](https://github.com/Dennis-Otto/promptline/compare/v1.52.0...v1.53.0) (2026-12-23)

### Features

- **Your X1 and O1 stay paired when the router gives them another address:** Promptline finds them again by their serial number and goes on, without the button, as it did for the C1 alone. Before, they were unreachable until you paired them anew.
- **Devices are found beside a VPN, WSL, Hyper-V or Docker:** the search goes out of every network adapter of the computer. It took only the one that the system chose, often not the Wi-Fi, so that you had to type the address.
- **A damaged project isn't lost:** where one wrong object, a picture that is gone or a copy that broke off kept a project from opening at all, *Open What Is Left* opens everything that can still be read as a new drawing and names what is missing. The damaged file stays as it is, and an earlier version is offered first where there is one.
- **An engraving on a layer that cuts gets the values of the material:** an object with a process of its own went to xTool Studio without power and speed, which then took its own. It has those of the drawing's material now, on the laser module that runs it, and *Check for the machine* lists them.
- **The chat hears what is wrong before you stand at the machine:** as it opens a plate or a step in xTool Studio, it learns at once what the check calls an error on it, such as an object beyond the working area, and tells you before you start.
- **Papercraft on US Letter,** beside A4, A3 and the mat of the C1.
- **One size for a set of labels:** several texts selected have one field for the size of their font, and several rectangles one for their corners.
- **A part larger than your laser comes in pieces that join.** A sign of 110 cm for a bed of 61 cm: Promptline says at once that it doesn't fit, on the canvas, in the check, in the inspector and in the chat, and *Split into Pieces…* cuts it into as few pieces as fit. The seams keep away from letters, holes and small engravings, and you drag them to where you like them. Round knobs or dovetails hold without glue; fingers and straight seams are for gluing. The kerf of your material is made up for, so that the pieces sit tight. What is engraved goes on across the seam, and each piece has a number, such as *Garden sign 1/2*. One undo takes it all back. In the chat, *split it so that it fits my laser* does the same.

### Bug fixes

- *Compare…* of a picture opens at the first click after the start. It opened nothing until another of the rarely used sheets, such as that of a QR code, had been open once.
- **Copies made quickly all come:** Ctrl+D or Ctrl+V pressed twice in a moment, or held, lost every other copy on a large drawing.
- **Escape asks before it throws a sketch away,** or the part of a picture that you painted for *Change only this*.
- A quote that can't be reckoned says so, and so does its PDF. The sheet said *Reckoning…* for good.
- A list of names or orders of more than 1 MB says that it is too large. It was ignored without a word.
- A product video comes as an MP4 wherever the window records one.
- A project on a stick or a server that isn't there now stays in *Open Recent*.
- An emptied price in the settings is refused with a word. It counted as 0, and every quote after it left the material or the ink out.
- An imported path that is scaled or sheared keeps the width of its line as its corners are rounded, or as it is cleaned up, joined or smoothed. A printed line came out thinner or thicker.
- The top sheet of a layered picture has no number, which stayed in sight on the finished picture.
- A template whose text names one of its parameters, such as *{width} mm*, has one field for both, and the text says the value.
- The time of a picture engraved by dots, as the diode and the fiber laser do it, comes from its dots rather than from a speed that doesn't count there.
- An assembly guide no longer lists a kerf comb or a material test as a part.
- Iron-on templates in pure blue are called blue, not purple.
- *Stop* ends an answer at once also while Claude Code changes its model. It could take ten seconds.
- Where the settings name a Claude Code that is gone, Promptline takes the one that it finds, such as the one that you just installed.
- The chat names the objects that kept to one that it removes, such as a hole that followed its side, so that none stays behind unseen.
- Applying a new kerf to the design names the inlays that keep their old one.
- *Before* under an answer shows the drawing without it while you hold Space or Enter on it, too, and the arrows look at another part of the picture in *Compare…*. Both took the pointer alone.
- As Windows signs you out, restarts or shuts down, the copy of what isn't saved is kept at once. The last one could be two minutes old.
- A point pinned on the corner of another path stays where it lies as that path is rounded, smoothed or cleaned up. It jumped to another point of it at the next change.
- The port of the tools takes none of the few numbers that no client opens, such as 6000 or 6667, with which the chat reached none of them.
- The check no longer fails on a lone point on a layer that cuts.
- **An SVG or a DXF from the chat makes up for the kerf** of the layer that cuts, as *File > Export* and xTool Studio do. Its parts came out smaller by the kerf, 0.15 mm for plywood, and its holes larger.
- **Boxes, gears, hinges, locks and cake toppers from the chat go onto the layer that cuts,** as those of the + menu do. They lay on the layer that engraves and went to xTool Studio with the standard cut of the material, or without a material with next to no power, whatever you had set for cutting, their finger joints loose by the kerf that nothing made up for. A living hinge that the chat drew there was engraved rather than cut.
- **One time for a job on the O1 or the C1:** the inspector, the plate and the check of the chat told the time that a laser would take, such as 5 min 28 s beside the 1 min 38 s of the print in the price. They tell that of the devices now.
- **The inspector shows every number whole:** a radius of 20.25 mm could stand there as 20.2, and a height of 18.19 mm lost its last digit too, without a sign that there was more.
- **A project that can't be opened always says so.** Started by a double click on a damaged project, Promptline could open its window without a word. And closing the window over a question or an error left Promptline running unseen, with an error of JavaScript, and kept its data from the next start.
- **The live video on the phone never says 0 fps while it plays.** It began with it for half a second, longer on a slow phone, and kept it in a browser that doesn't tell the page of each picture. The rate stands beside *LIVE* once there is a second of pictures to count.
- **A layer that the chat puts onto another laser module takes the material's values for it,** as the choice in the layers does. It kept those of the module before: the 100 % of the diode went to the CO₂ laser, which burns thin wood with it, and the 60 % of the CO₂ laser to the diode, which only scratches. Where the material has no values for the module, the chat tells you to check them.
- **What the C1 cuts keeps its size:** with a material chosen, such as card, each part came 0.1 mm larger, as the export made up for the kerf of a laser that no knife has, and no field on the artboard of the C1 showed it. The check warns there of details that the blade is too wide for again.

## [1.52.0](https://github.com/Dennis-Otto/promptline/compare/v1.51.0...v1.52.0) (2026-12-23)

### Features

- **How long the laser still takes, on the phone:** the tab *Live* says how long the plate runs. Tap *It Runs Now* as you start the laser, and the phone counts down, says when it is done at about and buzzes once the time is up.
- **The steps of a finished answer fold on the phone too:** thirty tools lie behind one row, "30 steps", which a tap opens, so that your question and its pictures stay in sight.
- The inspector says first what the laser does with the selection, such as *Laser: Engrave*, and changes it with a click: the outline of a sign becomes *Cut*, on the layer that cuts and in red. Below it stand the power and the speed, or a way to the materials where none is chosen yet.
- *Check for the machine* lists what the machine will do: how many objects it cuts, scores and engraves, with which power and speed, and that no material is chosen, if so.
- A quiet note at the lower edge of the canvas says why something didn't happen: what you clicked is locked, every layer is locked, or the drawing doesn't take the step. Its button unlocks what is locked. In the layers, a value that doesn't fit says why beside its field.
- One button under the field of the chat says who answers, at which pace and in which style pictures come, and opens all of it. The five lists and buttons that stood there leave the room to the messages.
- With nothing selected, the inspector has a list for the machine and one for the material in place of nine buttons.
- The settings list their groups at the left, and a field finds a setting by its words.
- *Size of words and buttons* in the settings makes the window larger, up to 150 %, or a little smaller. The drawing keeps its own zoom.
- Objects without a name of their own show their words or what they are, such as *Familie Berg* or *Coaster 1*, in place of *text-1* and *path-1*. The panels of a box have German names in a German window.
- The objects in the layers go by keyboard: the arrows select, with Shift several, left and right close and open a group, F2 names, and Tab goes on to the lock.
- A screen reader says before each message of the chat whether it is yours or an answer.
- **A drawing that you import knows what is cut:** red lines are cut, blue and dashed ones scored, and filled areas engraved, and layers named *Cut*, *Falz* or *Engrave* do what they say. A card shows what Promptline chose for an SVG or a DXF, and you change there what is wrong. Before, everything landed on one layer that did nothing until you gave it a process.
- **DXF files keep their layers and blocks:** each layer of the CAD drawing is a layer here, and each inserted block a group. Their colours come in as the file has them, also beyond the first nine, and dashed lines are told from whole ones.
- **The chat places DXF files as well,** and on such layers where you ask for it.
- **The kerf of each laser module:** the diode burns away another width than the CO₂ laser, but one kerf of a material counted for both, so joints that fit on one were loose or tight on the other. A kerf test now says which module cuts it, and the slot that fits is kept for that module alone. *Materials…* shows the kerf of each, a layer takes the right one when another module runs it, and the design is brought to the kerf of the module that cuts each part. Choose another module, and Promptline asks whether to bring the boxes and the kits of the design to its kerf. A kerf that you measured before counts for every module until another test tells it.
- **A kit drawn for another board fits yours:** the check names slots that are wider than the board in them and fingers that wobble in their gaps, by how much, and *Bring Slots to 3 mm* changes every slot and tab of the kit at a click; it does the same where the slots are too narrow. *Fit the Slots or Scale…* in the context menu, before *Scale Keeping the Slots…*, measures how wide the slots are now and brings a kit to the thickness of your material without scaling it.
- **How tightly to nest:** *Gap* and *Margin* stand under *Nest on the artboard*, 2 and 3 mm as before unless you type others. Parts never lie nearer than the laser burns away beside them: the inspector says so where you type less, and the chat gets the same limit.
- **What lies in the laser is asked at the start:** the welcome and the start page of each new drawing ask for the material, so that every layer has its power and speed before the first line is drawn. An empty drawing with a material chosen still closes without a question.
- **The 3D view shows your material:** the parts have its colours instead of always those of plywood, on the phone and in assembly guides too, with the engravings as the laser leaves them, light on slate. Clear acrylic is see-through there and in product pictures, and its engravings are frosted.
- **A new text has a size that you can read:** as high as fits the part of the sheet that you see, and the shape that you click into. It was always 10 mm, a dozen pixels on the whole bed.
- **Bring an assembly guide to the design of now with one click:** after you changed a size, moved a step or gave a part another place, *Update to the Design* in the editor of the guide draws its 3D pictures, its list of parts and its map of the plates anew. Your words, tips and photos and the letters of the parts stay, and it says which steps lost their parts. In the chat, ask for it. Before, the agent had to make the whole guide again, with other words.
- **Rename a parameter:** type another name over it in the inspector, such as `thickness` for `t`, and every formula that has it takes the new name, in one step. The chat does the same. Before, it took a new parameter, every formula by hand, and the old one taken away.
- **The next round of a series on the O1's board:** lay new blanks down, scan them and press *Place on blanks* again. The design goes onto the new blanks as it lay on the last ones, and the prints of the last round go. Before, every print on the board counted as the design, which came out shrunk into each blank, or it printed again beside the new ones. A print that you changed, such as another name, stays, and the sheet says so. The jig and the prints onto cut parts go on the same way, and so does the chat.
- **How sure the photo of the bed is:** a shadow across a board looks like the edge of the material, and a part placed there would be cut wrong. Edges that the photo of the X1 only guesses are now dashed in red on the canvas, the sheet of the X1 counts them, and the chat asks you before it places anything near them. A bright gleam on a shiny sheet that looks like a clamp is named as well.
- **No more small parts below the honeycomb:** enter how wide a cell of your bed is under *Laser* in the settings, and the check names the parts that would fall through it, or stand up where the head runs into them. *Hold with Tabs* gives each two tabs, which keep it in the sheet until you break it out. Without the number, everything stays as it was.
- **Trace in colours shows you the colours first:** the sheet draws each colour over the picture and names it, and a slider takes 2 to 16 of them, so that two shades of one colour become one before you cut vinyl. It always took six before, without a look. Specks can stay out, and the picture may go.

### Bug fixes

- **A message whose file is gone isn't lost:** where a file was moved, deleted or saved anew after you attached it, the message comes back into the field with its other files, and a note says which file it was. Before, the message showed in the chat and never reached the agent.
- **A photo of the bed on an empty drawing** shows at once. The start page lay over it until you closed it.
- Coasters, tags, gears, boxes, cake toppers, hinges and locks of the + menu come onto the layer that cuts. They lay on the layer that engraves and were cut all the same, but the power, the speed and the kerf that you set for cutting didn't hold for them.
- A new drawing knows its machine from the start. Until you clicked the machine once more in the inspector, the layers of the X1 had no choice of its laser module, those of the C1 had power and speed in place of its tools, and the O1 made no prints on top of each other.
- A photo comes in at a size at which it engraves sharply, in the middle of the plate, and is selected. A photo of a phone was over a metre wide, and the check called it too coarse at once.
- A tool chosen on the start page draws right away; the page lay over the drawing until something was on it.
- *Name plate* on the start page lets you type your own name before it asks the chat.
- The estimate of the price is in the currency of the settings, in the window and in the chat. It said € whatever was set.
- The steps of a job on several devices say what each does, such as *O1 druckt*, where the German *O1 drucken* read like an order.
- The handles of a small object no longer cover it.

## [1.51.0](https://github.com/Dennis-Otto/promptline/compare/v1.50.0...v1.51.0) (2026-12-23)

### Features

- **The setup installs Claude Code for you.** Where it is missing, *Install…* in the welcome opens a terminal that runs the installer of Anthropic and then the sign-in in your browser; *Sign In…* and *Update…* do the same for one that is signed out or old, and for Codex. The sheet turns to *Ready* by itself.
- **Codex is found as a command-line tool too,** as npm, Homebrew or its own installer puts it on the computer, so that ChatGPT works in the chat on Linux as well.
- **F6 goes from part to part of the window:** from the canvas to the sidebar, the status bar, the title bar and the tools, Shift+F6 the other way round, and each part gives the keyboard back to the button that had it. With Tab alone, the way from a drawing of 300 parts to the chat was 300 keys.
- **A screen reader hears what happens:** that the agent begins and is done, each of its messages also where two come at once, the pictures and files that it made, and each stage of a download or a depth map. The names of links are read without their addresses, a tab of a project says its name once and whether it has changes, and every sheet says why it refuses a value.
- ***Remake with Picture Model* says what it costs** before you click it, in the bar over the canvas, in the inspector and in the menu: the price of a picture where your picture model has one, or that it is charged to your key.
- **The steps of a finished answer fold.** Four or more steps in a row that went well become one row in the chat, such as *28 steps*, so that your question and the answer stay in sight. A click shows them, a step that failed stays in sight, and the search of the chat finds them all the same.
- **A guide says where the design changed since:** the editor of an assembly guide names the parts that have another size or shape now, lie elsewhere on their plate or are gone, and the chat hears it with every edit of the guide, where an old guide went on showing the old parts without a word.
- **Engraved pictures in a guide in the greys of their burn:** the list of the parts shows a photo that the laser engraves as it comes out, and only a printed one in its colours.
- **More 3D files open:** a 3MF whose objects lie in files of their own, as slicers for 3D printers write it, and a GLB with shortened numbers. A GLB that is compressed says so, and how to export it.
- **The window says what its buttons do.** *Open in xTool Studio* stands in the title bar by its name, each panel of the sidebar has its name under its icon, and the check in the status bar says *Ready* or how much there is to check, to a screen reader as well.
- **Layers at a glance:** each layer is a card with a bar in the colour of its process, and power, speed, passes and kerf stand under their names instead of as numbers alone.
- **A welcome that shows the way:** the sheet of the first start says how you work with Promptline, *Describe it*, *Check it*, *Make it*, with the icons that you find in the window. The start page has a new idea, a drawer organizer of boards with joints.
- **For the contrast themes of Windows:** what is chosen, pressed or selected has a frame there, where it couldn't be told apart before, and *more contrast* in the settings of the system makes grey words and faint lines clear.
- **Nesting keeps together what belongs together:** what lies on a part goes with it, grouped or not: the holes of a panel, the text on a tag, the print of a sticker inside its cut contour. A kit from the web, one group of loose outlines, keeps its slots, and a sign its words, where nesting laid each outline somewhere else before.
- **Folds of a PDF on a layer of their own:** the dashed lines of a plan come in apart from the solid ones of the same colour, so that you score them rather than cut them.
- **Names from most of Europe in the single-line fonts:** Łukasz, Jiří, Gergő, Ștefan and Yıldız are engraved as lines too, each letter in the hand of its font, where there was a gap before.
- **The check names slots that are too narrow for your material.** Boards that cross in half a slot each went together in 3D even where their slots were up to 0.7 mm too narrow, as in a design drawn for a thinner sheet, and nothing said so. Now the check names them with by how much, as it did for holes, before you cut a kit that doesn't go together.
- **You see what you vectorize.** *Vectorize for the Laser* shows the drawing over the picture as it will be, follows each change and says how many shapes the laser gets to make. A slider sets how dark is dark, and *Automatic* finds it from the picture itself, so that a faint pencil sketch or a photo of a sheet comes out at once.
- **Leave out the specks of a scan** below an area that you choose, in the sheet and in the chat, which also warns of a drawing of more than 2,000 shapes.
- **SVG files with symbols and clones** come in whole: what Illustrator and Inkscape draw again with `use` was left out before.

### Bug fixes

- A project older than a month, or from another computer, can chat again. Claude Code had thrown its session away, and every message ended with *The agent stopped before it was done*; now it reads the messages of the chat again and goes on.
- Claude Code is found where its installer or Homebrew put it, also when macOS opens Promptline from the Dock, and right after the installation.
- An agent that is missing, signed out or too old says so in the chat, with a button that opens the setup, not with *Please run /login* or an error of the system.
- Codex on a shaky network no longer fills the chat with red errors while it goes on working. The chat shows quietly which try runs, for Claude Code too, and says when a long chat is summed up.
- An error of the service shows once, not twice, and one of Codex no longer names Claude Code.
- A 3D model sent while Claude Code works reaches it as a file, not as 100,000 letters of broken text that used up your plan.
- The models of ChatGPT come into the list once you signed in to Codex, without a new start of Promptline.
- **Aligning to marks** lays the cut onto the print also where you moved the design while the camera looked. It lay beside the print before, without a word.
- **Coasters side by side on the O1's board:** blanks that cover most of the board, such as three round coasters of slate or clear acrylic in a row, are each found by themselves. Before, the scan made one outline of the whole board of them.
- **Holes in blanks:** the round hole of a keychain, a ring or a tag of clear acrylic, glass, mirror acrylic or brushed metal is found and stays free of print. Before, it was filled, and the scan said that it was sure of the outline.
- **Rounded corners of blanks:** a corner no longer comes out sharp, up to 2 mm beyond the blank, where the side beside it took a little of its rounding.
- **Large sheets in the X1:** the far side of a sheet, where the camera's light is weaker, is no longer taken for burnt. The sheet keeps its true edges and has no false holes in its zone, and *Cut around print* on the photo follows the print there, where it could cut along the shade and miss the print.
- **Small blanks in the X1:** pieces from about 22 mm across are found on the photo of the bed, such as wooden coins and tags, where they had to be about 27 mm.
- **Sign-in and agents on every free port:** on a computer that gives out free ports from a low number on, as some with Windows do, Promptline no longer waits for the sign-in at OpenRouter, or for an agent, at a port that browsers refuse to open.
- A screen reader no longer reads out the position of the pointer with each move of the mouse, nor each megabyte and second of a download.
- The question before the laser head moves is read in the language of the app, not always as English.
- The view buttons of the crystal in 3D keep the keyboard and say which one is chosen, and the note where its export was saved comes also where the drawing changed meanwhile.
- *fit* of the chat makes a 3D model no larger than the crystal is deep: its front and back were left out before. Several layers of a flat picture count to how deep it reaches, and a plate that the drawing doesn't have is refused, not shown as an empty crystal.
- An API key of OpenAI that may only make pictures can be saved. It was refused as wrong, as it may not list the models.
- The Gemini API no longer sends you to check your key where it was the picture that it couldn't read.
- After a depth map that failed, as with too little memory, the next one starts afresh. Before, each further try failed too until you had waited two minutes.
- A font that a project brings along no longer counts as missing where another project without it was open a moment before.
- A material whose file couldn't be written, as on a full disk, no longer comes twice once you try again.
- The programs that you allowed to use Promptline stay allowed after a crash or on a full disk: their file is written whole, and a broken one is put aside.
- An animated GIF that you sent to the chat is no longer offered as a picture for a guide, which can't show it.
- A project opens by a double click also on desktops of Linux that give its address in place of its path.
- The spacing of the grid is written as the language writes numbers: 0,5 mm in German.
- The search of commands finds *außen* also as *aussen*, for keyboards without ß.
- *Draw lines* in the chat draws lines. With one picture in the drawing, it turned that picture into a line drawing.
- **Engraved pictures burnt in, in 3D as well:** the 3D view, on the phone too, and the pictures of an assembly guide show a photo that the laser engraves in the colour of the burn, its light the wood, where it lay on the part in its own colours. What the O1 or the ink of the C1 prints keeps its colours.
- **Every guide can be edited and opens on the phone:** a guide made with an empty tip, subtitle or time, or with a very long name of a part, came as a PDF, but *Edit* said that its files were gone, and the phone didn't show it. Guides of before with such texts open again. A guide of more parts or steps than fit says so before it is made.
- **The map of the plates shows round and rectangular parts with holding tabs whole:** they had a grey hole in their middle, and SolidCraft got their outline in pieces.
- **The list of the parts keeps its three columns** beside a part with a long name, and a photo on a part no longer covers its lines.
- **A step that you move in a guide comes into the chapter where it lies then,** where it cut that chapter in two; a chapter with a new title keeps its picture on the cover; and *Hold* goes once the part that it waits for is on already, and speaks the language of the guide.
- **The selection rectangle takes what it touches,** not every shape whose box it meets: a drag inside a frame leaves the frame, and one beside a slanted line leaves the line.
- **Parts on the second plate line up with that plate:** its edges and its middle catch a part that you drag, and the distance beside it runs to the edge of its own plate, not to the parts of the plate before.
- **Bridges and connectors of letters are as wide as you say,** also in a text that you dragged larger or smaller.
- **Alignment marks, the outlines of pieces and the areas round holders** no longer go onto a hidden layer, nor the marks onto a layer that you set to cut.
- **A living hinge bends instead of breaking:** its slits now run out over both edges of the part. Before, a strip along each edge stayed whole over the bend, and that strip broke. The columns of slits also never lie closer together than the material holds, a part that is narrower where it bends takes slits of that width, and the sheet starts with a radius for which the slits leave room. A hinge that is already in a drawing stays as it is: delete its slits and make them again.
- **A preset stays with its laser module:** values that you kept from a layer of the diode, such as a cut at full power in three passes, are no longer offered to a layer of the 55 W CO₂ laser, which they would set on fire, nor the other way round. Each module can have its own *Dark*. A preset that you kept before says no module and is offered as before; keep it once more to tie it to the module of its layer.
- **A material test keeps its values:** choosing the material of the drawing after *Material Test…* set every cell of the grid to the same power and speed, so that all of them came out alike, and gave the comb of a kerf test a kerf, so that it told a wrong one. The cells and the comb now stay as they are, and so do the layers of an inlay, of which one is of another material.
- **New layers have the power of your material:** the layers that a puzzle, a jig, a folding, a layered picture and other tools bring went to xTool Studio without power, speed and kerf. They now take those of the material of the drawing, and an iron-on template of plywood or acrylic takes its own.
- **A box fits your sheet:** *Box with Finger Joints* starts with the thickness and the kerf of the drawing's material, no longer always with 3 mm and 0.1 mm.
- **Gears of 106 teeth and more** no longer get a small cut into the root of each tooth.
- A kerf as wide as the slots of a box or the holes of a hinge, such as 1.5 typed for 0.15 on thin card, is refused instead of turning them inside out.
- *Join* closes an outline where another line begins at its seam, such as a leaf with its stem, so that you can fill it.
- The time of a job counts the lines per cm that a layer sets, and the sheets of a layered picture on the second plate stay side by side.
- The live video of the X1 in picture in picture on an iPhone ends after its 30 minutes, with its last pictures played. Before, the player got no word that it was over, and the last picture of the laser stood still on the home screen.
- A jig on the O1's board shows where the newest scan finds it. Before, its outline and its blanks stayed where the corner stop had put them, while the prints went where the jig really lay.
- Selecting everything on the board before **Print into the jig** no longer takes the outlines of the jig for a part of the design, which made every print tiny.
- **Several objects at once in the layers panel:** a drag of one of the selected objects onto another layer takes all of them along, where only the one under the pointer moved.
- **Cut in Vinyl and Iron-on Template:** both sheets have the look of all others now. They were as wide as their longest line and lay over the drawing, and their buttons were bare words.
- **Names in the inspector are no longer cut off** in German, such as *Materialstärke* and *Zinkenbreite*.
- **Sheets are solid,** so that no dark drawing shines through their words, and words on the sidebar stay readable over a black engraving.
- **The start page** covers no tools in a small window and stands in the middle once the sidebar is hidden.
- **The title bar** begins at the edge on Windows and Linux, where a gap stood, and the bars that scroll are slim.
- **Make Sharp** goes on by itself where the computer can't start its helpers any more, where it could wait for ever.
- **The last group onto a plate stays whole:** nesting several signs, tags or a series of names onto plates took the last one apart where it came alone onto its plate, and left its text on the plate before. The same happened to a group that the chat was told to move as one, to the drawing of a single SVG file that fills the material, and to a series of one line.
- **Tighter nesting:** parts lie just as far apart as the gap says, not up to half a millimetre more, and a part as large as the room for it fits. A board often takes one more part, and the rest for the next job is larger.
- **Quick nesting of large jobs:** panels with hundreds of holes take seconds rather than most of a minute, and hundreds of parts that may turn try twice as many layouts in the same time.
- **Locked parts stay:** the button *Nest on the artboard* leaves them where they are, as the chat does.
- **PDFs with transparency:** objects in a transparency group, as Illustrator, Affinity and Canva write them, came in at the wrong place or not at all, and the shades of a drop shadow came in as extra black and white shapes.
- **Holes stay at their edge:** a hole or a slot that follows a side of a panel keeps its place when you round the corners of the panel, smooth it or remove a part of its path. It jumped to another side before.
- **The chat of a project** goes on with the session that the project names only where it has the form of one of Claude Code or Codex. Otherwise it starts a new one, with the messages so far.
- On Windows, Claude Code and Codex get each folder and file by its whole name, also one with `%` in it.
- **Stop ends the word that the agent says nothing:** a task that you stopped, or tried again, while the agent said nothing for a while could show *No answer for … s* once more as its program ended, with buttons that did nothing and stayed in the chat.
- Where SolidCraft is closed just as Promptline opens your saved model in it to read your changes back, the chat says so and can ask again. Before, it said that SolidCraft has no build of this design.
- A part that you add in SolidCraft at a slant, such as a brace, comes into the plates. Its thickness was read far too large, so that it always stayed out.
- A new part from SolidCraft goes onto the layer of the other parts, also where you changed the first of those as well. It could land on another layer that cuts, a hidden one too, where the laser would have left it out.
- The pictures of the model in SolidCraft look at it as it is after you changed it there and saved it. They kept the camera and the places of the parts from before the change.
- **Two boxes with a hinge, latch or lock each** get one each in 3D. All of them went onto the first box, inside each other. A second latch for the same box now lies beside it, and the answer in the chat says why.
- **Papercraft tells you in your language why it made no paper**, and what helps: a face larger than the sheet, a damaged file, a model that is flat, or parts that aren't put together yet. It said so in English only, partly in the words for the agent.
- **Why no picture came** the chat says in your language and to you, with what helps, such as a missing key, used up credit or a limit of the provider. It showed the English words for the agent, "The user adds one in the settings".
- **Models of 3D open more reliably:** a binary STL that has more after its triangles, as some programs write it, is no longer refused, and a side with a dent in an OBJ or PLY, such as the front of a letter, comes in whole instead of with faces across the dent. That holds for papercraft, flat parts and crystals.
- **Papercraft is as large as you ask,** also where the file holds a stray point or the model is simplified, and a model of painted faces and faces with a picture prints both.
- **A quote in another currency than the euro** no longer names the German law on small businesses where you charge no VAT.
- **German texts:** the kerf is the *Schnittfuge* everywhere, *Zerlegen* is the same in the menu and the chat, the phone names the menu entry that you really see, and the note on a quote about the price of the material can be understood.
- **Small ones:** a suggested answer with two quoted words keeps its quotation marks, a link with a question mark no longer makes the phone say that the agent asks you, and a task that goes on the next morning after a limit starts at the right time on the nights when the clocks change.
- **Trace in colours finds the colours of a logo.** Red and blue could come out as one purple, the soft edges of each shape as thin rings of their own, which were cut or engraved a second time, and the paper of a photo as thousands of specks.
- **Middle lines are drawn as the pen went:** straight to their ends, sharp at their corners, true circles, and without the hairs that a rough edge left on them.
- **Traced shapes have the corners of the picture.** A rectangle came out with its corners cut and its sides a little slanted, by half a pixel, and a corner whose edges were soft came out round.
- **Selecting the drawing of a traced photo no longer freezes the window.** With 32,000 shapes it stood still for 40 seconds, now for less than half of one.
- A second click on *Vectorize* with *Keep the picture* laid two drawings on each other, which the laser burnt twice.
- The drawing of a picture in a group stays in the group.
- **Part letters never go on a layer that cuts,** where the laser would have cut them through the parts, nor on one that is hidden or locked. The letter of a door cut out of a wall is no longer taken for one of the wall, which lost the door its letter when the wall was lettered again.
- New parts from SolidCraft that don't fit side by side lie in rows; they ran onto the plate beside theirs.
- SVG files that the chat places beside each other on a second plate lie in rows there rather than one below the other, and never on a hidden layer.

### Performance

- A grainy scan is traced into outlines or middle lines in less than half the time, with about half the memory.

## [1.50.0](https://github.com/Dennis-Otto/promptline/compare/v1.49.0...v1.50.0) (2026-12-23)

### Features

- **The pages that the chat names are links.** An answer that looked something up shows its sources as links in place of raw Markdown, on the phone too, with the site that each leads to. A click shows the whole address and asks before your browser opens it. An address in your home network never becomes a link.
- **The 3D view looks straight from the front, a side, the back or above** at a click, in the window and on the phone. The keyboard turns, moves and zooms the model, too: the arrow keys, Shift with them, and + and −.
- **The check fixes what it can.** A finding of the check for the machine now has a button where the fix takes no eye for the design: *Remove Doubles* keeps one of the shapes that lie on each other, *Close Outline* joins the lines of an outline and closes a gap of up to 0.5 mm. Undo takes either back. Every finding also says what to do about it, not only what is wrong.
- **More mistakes found before they cost a workpiece:**
  - letters of a script font that run into each other, and outlines of one object that cross, which come out in pieces;
  - an outline that one path holds twice, and shapes or pictures engraved twice on one layer;
  - with a photo of the bed, a part that lies over a hole or a burn in the sheet;
  - a material that is none for a laser, by its name, such as PVC, ABS, PTFE or polycarbonate.
- **The blocks of a DXF come in:** a hole, a hinge or any other part that a program of CAD keeps as a block comes in wherever the drawing inserts it, turned, scaled, mirrored and in rows, where it stayed out before. Arcs of ellipses come in too, and splines come in as true curves instead of a polygon.
- **Many more fonts of your computer:** Helvetica Neue, Avenir, Futura, Gill Sans and most others of macOS, Cambria on Windows, and the fonts of Chinese, Japanese and Korean, such as Microsoft YaHei, SimSun, Yu Gothic, MS Gothic and Noto CJK. They come several in one file or are larger than 10 MB, and were missing from the list until now. The first start after the update reads the fonts anew, for a few seconds beside your work.
- **Paste files copied in Explorer or the Finder:** Ctrl+V takes what a drop onto the window takes: SVG, DXF, PDF, Illustrator files, pictures, projects and models of 3D. Until now only a PDF came in this way.
- **Sums and units in every length:** `90/2 + 5`, `9 cm` and `3/8 in` go into the fields of the inspector, the layers and the sheets as they are. What could mean two lengths, such as `90 + 5 cm`, is refused.
- **Several objects at once:** the inspector shows the fill, the stroke and the width of the stroke that they have in common, says *Mixed* where they differ, and changes them all in one step.
- **Why a value is refused** stands below its field now, not only in a tooltip.
- **A colour in three digits,** such as `#f00`, is taken.
- **Promptline Lite measures what you tap.** A tap on an object of the canvas shows its size in millimetres, and two objects show how far apart they are, as the window measures them, so you can check a part beside the laser.
- **A message on its way shows in the chat of the phone** with *Sending …* until Promptline has it, instead of leaving the field and coming back a minute later where it didn't arrive.
- **Your own materials look like themselves.** The material preview, its picture for a customer and the product pictures show a material of your own as its name says: *Schiefer rund* is slate, *Black acrylic 3 mm* black acrylic, *Eiche 4 mm* oak, and so on for stones, metals, plastics, leather, card and common woods, in English and German. All of them looked like birch plywood before.
- **Product pictures in truer light.** A side toward the light shows the colours of the design as they are, no longer washed out, each side of the piece is lit alike, and the shadow on the floor is soft: sharp where the piece stands, softer farther away.
- **Earlier versions of a project.** *Earlier Versions* in the menu *File* lists what you saved before, by day and time, and opens it in a tab of its own while the project stays as it is. So a save too many, a step of the chat that you notice too late or a file that no longer opens costs minutes, not the project. Promptline also keeps what another computer wrote into the file before you save over it. The versions stay on your computer, up to 1 GB for all projects, and go a month after the last save of a project.
- **Templates by the chat:** the chat renames one of your templates or deletes it, where you ask for it.
- **How exact the camera is aligned:** *Align the camera* says how far the crosses still lie from where they belong, in tenths of a millimetre.

### Bug fixes

- The material preview shows what the laser makes: a white or light area burns like any dark one, a line without an area is as thin as the beam however wide it is drawn, and a picture on a layer that cuts or scores isn't there. Before, the white background of an SVG looked like bare material and then burnt whole.
- An engraved picture that changes its size is engraved again at once, in the same step. Its dots grew or shrank with it before, so that the laser burnt them too far apart or on each other.
- A picture in the material preview lightens slate, acrylic and anodised aluminium, as the laser does, and shows in the brown of the burn on wood. What the O1 prints, and the C1 with its ink, keeps its colours.
- The check warns of what the laser makes otherwise than the canvas shows it: lines to engrave drawn 1 mm wide or wider, white or light areas to engrave, and pictures to be cut or scored. The agent hears of them after its turn as well.
- An object without a fill and a stroke shows on the canvas as a hairline in the colour of its process: it was invisible, but the laser cut it.
- Corners rounder than half of a side stay round in the SVG, as on the canvas, rather than oval.
- An image that is still loading in one tab never shows the picture of another tab in its place.
- The photo of the bed under a plate of another machine is veiled beyond that plate, not beyond the size of the first.
- The canvas draws on where the graphics card resets just as the window changes its size. It failed with an error before.
- Lines of code with blank lines in an answer of the chat stay whole.
- The 3D view draws itself again after the graphics driver started anew or the computer woke up, and stays sharp on a second screen of another resolution. A model of thousands of parts turns more smoothly.
- **Edit Materials:** the field that is wrong is marked, and *Done* no longer closes the sheet over a value that it didn't take. A price asks what it is for instead of vanishing. A preset added right after a value was typed keeps that value. Changing one field no longer rounds the others, which counted a kerf as measured. The arrow keys go through the list.
- *Papercraft…* says at once which number a shape can't take, where the sheet closed first.
- Enter keeps the numbers of the offset between two devices.
- *Change its numbers…* of a hinge or a lock keeps a thickness such as 3.175 mm and a kerf such as 0.125 mm as they are.
- The check no longer calls an outline open that ends where it starts, or whose single lines meet all round, as a DXF often has them, and two holes near each other are one finding, not two.
- A group copied into another drawing stays a group, and a label, a pinned path or a bent text pasted there no longer goes to another object that happens to have the same id.
- A point added to a path, or taken from it, no longer moves the points of other paths that are pinned on it.
- For the C1, the check also looks at objects that name the process of their layer themselves, such as the panels of a box, and a helper line on a layer no longer keeps a tool from it. The time of a fill with the bold tip is right, and the passes of the ultrasonic chop and punch come back with a project of xTool Studio.
- **A key meant for the chat no longer moves a device.** The question before the X1 moves its head, or the O1 or the C1 scans, takes the keyboard as it opens. Whoever was still typing to the chat could say yes with the next space or Enter. A yes counts now once the question has stood there for a moment; *Cancel* counts at once.
- **Pictures without a background are no longer black for the agent and the phone.** A logo in black on nothing came to the agent, to a phone, to the previews of the chat and to fal.ai as a black square. They see it on white now.
- **The C1 stays paired when your router gives it another address.** Promptline finds it again by itself, where you had to pair it anew at its button.
- **A scan of the C1 goes on when the WLAN loses an answer.** The C1 scanned on, but Promptline said that it doesn't answer.
- **Tracing a blank leaves alone what you do meanwhile.** A scan fetched while the search ran was replaced by the one before, and an outline drawn meanwhile could make the trace fail.
- **A 3D model of fal.ai isn't lost to a short break of the connection.** It is made and billed all the same, so Promptline asks again for a minute.
- **Downloads of models that stand still** end after a minute without a byte, so that you can start them again. Before, every later depth map waited for them.
- **Projects with a chat of an older Promptline open on a full disk too,** and a pairing with a device survives a crash while it is saved.
- The bar above the canvas says why where the picture for a depth map can't be read, instead of drawing on for good.
- **Holes and labels no longer jump onto a new shape.** A hole that follows a side of a panel, or a label in the middle of a plaque, stays where it is when the panel or the plaque is deleted. Before, it could jump onto the next shape you drew, and a finding of the check that you had let stand for the old shape could hide the same finding of the new one.
- **One parameter changes every number of a part.** A T-slot whose screw and nut both follow a parameter could take the new nut and keep the old screw, without a word. The numbers of a part now change together.
- **Formulas that can't work say so.** A formula for the width of a path, or one that comes to a width of 0 mm, was kept without any effect. It is now refused with the reason, also where a parameter would make such a size, and the message names the object.
- **Clean Up Paths keeps the line to cut.** With a helper line, or a line on a hidden layer, exactly under a line to cut and both selected, the line to cut could go in place of the other.
- **Jigs, puzzles and layered parts go onto a layer that you see,** never onto a hidden one, which no export and no job takes.
- **Objects that follow a side go onto any plate,** also one more than a metre away, where the move was refused before. Two objects that keep to each other stay where you put them, where they moved on at every step.
- **A picture laid onto its print** on the O1's scan is found also where its size comes from its transform.
- **PDF files with a clip in the shape of a star** drawn in one line keep all that shows in it, and the import counts a fill round a hole of its clip among the shapes that it shows whole.
- Parameters and fonts with names such as `constructor` can be undone, and the name of a plate never ends in half an emoji.
- **A cut-out engraved on slate:** inverted, made darker or softer, a picture with a clear background burned that background as well, all of it where it was inverted. What is clear stays clear now in every setting, and *Auto Levels* goes by the picture alone.
- **Folding boxes fit what they are made for:** the length, the width and the height are those inside, where the board took its thickness from them, and the lid is as deep as its tuck needs, where it was twice the board too deep. A box that you made stays as it is until you change one of its numbers.
- **Envelopes close:** the top flap reaches over the bottom one, where a gap showed the card. A new envelope starts for a card of 148 × 105 mm, which fits onto A4.
- **DXF files:**
  - Promptline reads its own DXF of a large drawing again, and any other whose polylines have more than 20,000 points between them.
  - A broken angle no longer keeps the import busy forever.
  - Files in mils, yards, microns and decimetres come in at their size.
  - The points that only shape a smoothed polyline are no corners of it any more.
  - Two layers whose names differ only in capitals keep apart in an export.
- **The check** finds specks and slits smaller than the kerf, such as those of a traced picture, as details too fine to cut.
- **A parameter named *Pi*** counts for every parameter that reads it, in whatever order they were made.
- **Dimension lines** show the layer of the dimensions again where it was hidden, on which new ones stayed unseen.
- *Paste* in the context menu is there for what another program copied too, where it was grey until you copied something in Promptline.
- Why a font file doesn't load is said in the language of the window.
- **Several plates keep their parts:** another machine, size or turn of the artboard moves every plate with what lies on it, in the window, in the sheet *xTool devices* and in the chat. The parts of plate 2 stayed where they were, so that they lay on plate 3 or between two plates and went to xTool Studio with the wrong job, or with none. The drafts of variants go along the same way. *Fit to content* no longer makes one artboard round all plates: it takes the largest of them.
- **A machine of your own:** the inspector of the artboard shows again, with its name, its finest detail and its lines per mm, and the button that deletes it.
- **A locked outline and its holes** stay together with *Fit to content*, which moved the holes alone.
- **A width or a height typed** for a rectangle or a picture that is flipped or turned keeps its left and its top edge, where it grew to the left or up; so does one by a formula.
- **The size of a text that you made larger by its handles** says how large it is now, and so do its capitals and its letter spacing.
- **A value typed for a locked object** says that it is locked. A place was dropped without a word, while a rectangle took a size all the same.
- **A project opens once.** A file that a tab has already shows in that tab, with its changes. It came a second time in a tab of its own before, and each save of the one wrote over what the other had saved.
- **A file that was changed elsewhere asks first.** Where another computer or another program wrote the project since you opened it, such as through a synced folder, *Save* lets you save it under another name, over it, or not at all. It wrote over it without a word before.
- **What you draw while a project loads stays.** The project gets a tab of its own then; it took the place of your drawing before. The same goes for the tabs that come back after a crash, where one could take the place of another.
- **A full disk no longer takes your changes.** The window closed without asking about them where it couldn't note its size and place. Settings and the list of recent projects that can't be written hold nothing up any more.
- **The head of the X1 or the O1 comes home before Promptline closes.** Closed in the middle of a measurement or a detail photo, Promptline left the head over the bed, and the bed of the X1 raised. It asks now, says what it waits for, and closes a moment later.
- **A message from the phone never gets lost:** where no window of Promptline is open on the computer, the phone says so and keeps it. A message that comes while the window asks about your changes is asked about too.
- **Each thing into its own project:** the note about a limit of your plan, a view of SolidCraft, a quote and a remade spot of a picture stay in the chat that asked for them, though you are in another tab by then, and a step for xTool Studio that you were asked about opens only from its own drawing.
- **A sheet stays with its drawing:** while a sheet is open, Ctrl+Tab, Ctrl+T, Ctrl+W, Ctrl+N and Ctrl+O no longer take the drawing away under it, and one that works on objects of the drawing, such as that of a code, closes when another project comes all the same. Its button could change another object in the other project before.
- **Work that takes a while stays in its tab:** letters bridged or welded, a slider of a picture let go and shapes being combined no longer change or show anything in another tab that you choose meanwhile.
- **A picture moved while it was being engraved, traced or cut out** keeps what you chose: Promptline makes it again from the picture as it lies now, where nothing came of it before.
- **One choice on the canvas at a time:** *Keep on a side*, then *Keep on the centre*, and the click goes to the last one; before, it went to the first, and the other took a later click without a word. Escape while you choose where the red dot measures leaves the selection alone.
- **Place on Material** opens the design in xTool Studio only once it lies on the material.
- **With every layer locked,** the sheets of a box, a code, a cake topper and a mechanism say so, instead of "[object Object]" or nothing.
- **The sheet *xTool devices*:** Enter in the address searches there instead of closing the sheet, and a call that fails says why and leaves the buttons to be used.
- **Templates and recipes** go only once you agree, and so does a template that one of the same name would replace.
- **The chat stays at its newest message** as its pictures load, and when you come to it from the tab of a longer chat.
- **A file dropped onto the list of the layers** opens or comes in, as beside it.
- **Names in the list of the layers:** a name that another object has is marked as such, and a name that you leave open no longer holds the list of another tab back.
- **Materials:** a value typed right before *Add preset* or another button stays.
- **By the keyboard:** the history and the list of features keep the focus where you were, Escape puts back a guide that you drag, Arrow Up in the search of the + menu goes to its last tile, and Escape there returns to the + button.
- **A frozen picture of the X1 is live no more.** Where the Wi-Fi broke off, the phone showed the last picture of the laser marked *LIVE* for minutes. *LIVE* now goes after three seconds, the phone says why, and the video plays on by itself.
- **The phone notices that the computer sleeps.** It showed itself connected, with the state of before, until you switched to another app and back.
- **A tap that didn't get through is given up after ten seconds.** *Undo*, *Stop* or a recipe tapped while the computer slept happened once it woke up, once for each tap.
- **A logo with a transparent background** reached the agent from the phone as a black picture. It stays clear now.
- **An offered answer goes once,** also after a double tap.
- **The chat of the phone opens at its newest message** and stays there as the keyboard opens. It opened a bit above its end, and the keyboard hid the newest messages.
- **Promptline Lite fits a phone held across,** a small one with its keyboard open, and one that shows a step of the device test: the bars take a line, the live video has its buttons and a step of a guide its words beside it, and *Send*, the buttons of the canvas and the answers of the test stay in reach.
- The phone keeps what you typed for a recipe or a template where Promptline can't be reached, says so while pairing instead of calling the code wrong, opens one pad for a sketch however often you tap, goes back to the plain drawing where the picture as lasered doesn't come, and fits a plate that is made on another machine by its own size.
- The sound at the end of a turn plays from the first tap on more phones.
- **Product pictures of slate, acrylic and aluminium** show an engraved photo as the laser makes it, light on dark. It was one light rectangle. Pieces of slate and aluminium keep their dark edges, as no laser cuts them.
- **Product pictures of prints:** what the O1 prints, and the C1 with its ink, keeps its colours, where it looked burnt into the wood. A picture on a layer that scores is not shown, as no machine makes anything of it.
- **Product pictures from below** no longer show the piece under a brown film, and a picture on the piece that can't be read is named instead of left out.
- *Product picture…* says in your language what is missing while the piece isn't put together.
- **The pads of the sketch and of *Change only this*:** the palm beside a pen or a second finger no longer draws into your stroke, and Shift with Ctrl+Z no longer takes a stroke away.
- **Sticker sheet:** a wrong width of the peel border no longer stops a sheet that is kiss cut, where its field doesn't show.
- The history in German writes numbers with a comma.
- A screen reader reads the hint of a setting and why a value was refused with its field, and says which step a box of the steps belongs to.
- **Save As and Export ask before they write over a file.** Where you typed a name without its ending, Promptline added `.promptline` or `.svg` and wrote over a file of that name without a word. The dialog comes again with the whole name now, and asks.
- **A save counts for its own tab.** If you chose another tab while a large project was still being written, its tab went on showing changes, and a new project asked a second time where to save it. *Save As…*, *Export…* and *Import…* stay with the project that you chose them for as well.
- **What an older Promptline doesn't know isn't lost silently.** A project that a newer Promptline saved says so as it opens where it holds more than this one knows, before a save would take it away. The same goes for a chat that can't be read and for a file whose bytes got damaged.
- **Files are whole or not there.** A full disk or a crash in the middle leaves the SVG, DXF, PNG or PDF that you exported before, and no half file for xTool Studio.
- **Why it didn't work, in your language:** a full disk, a file that another program has open, a disk that isn't connected or a name that is too long is said in words, with what helps, and no longer as `ENOSPC: no space left on device`.
- **Pictures that you paid for come through** also where the disk is too full to note what they cost.
- **A layer with another process never keeps the old power:** a layer that you or the chat changed from *Cut* to *Engrave* went to xTool Studio with the power and the speed of the cut, which chars an engraving or sets it on fire. It now takes what the material of your drawing says for the new process, and no values where the material has none. An object with a process of its own no longer takes the values that its layer has for other work either.
- **New layers of the chat fit your material:** a layer that the chat adds has the power, the speed and the kerf of the material that you set before, so that joints drawn on it fit.
- **Vinyl never goes to a laser from the chat:** the chat opens no plate in xTool Studio on which a laser would cut vinyl, which gives off chlorine.
- **The chat no longer loses what it asked for:** where the agent gave a tool a value under a wrong name, such as the size of a text, the tool made something else and said nothing. It is told now and corrects itself before anything happens.
- **Plates of another machine:** a preview of a plate on the O1 or the C1 shows all of it and nothing beside it, and a new icon goes into its middle. Boxes, kits, cards and parts that the chat adds go onto the plate that you look at, not onto the first.
- **Photos of the bed at the right height:** where the red dot measured nothing, a photo that the chat takes lies at the thickness of your drawing's material rather than at 3 mm, and a material that your library doesn't have is no longer taken for 3 mm.
- **Small mistakes of the chat:** two layers or two boxes of one name are asked for by their ids instead of taking the first, a text takes the gradient that you ask for, a text in a single-line font stays a line where it also gets a colour, and an outline that you locked keeps its layer.
- **Changes from SolidCraft come from the right project:** where the last model built in SolidCraft was of another project and still open there, reading the changes back compared that one, and could put its outlines onto the plates of this project. Now only a build of the same project counts.
- **An open lid stops the X1's head:** where you open the lid in the middle of a detail photo, of *Align to marks* or of a measurement, the head and the bed stop and stay where they are. Before, they went on, and home under the open lid.
- **Aligning the camera with a small piece of card:** what looks like a cross beside the card, such as the lines of the honeycomb, no longer turns the alignment wrong. Only crosses that lie to each other as the test has them count, and where too few do, the alignment stays as it was and the sheet says so.
- **A bed that stays up is said:** where the bed of the X1 doesn't go down after a measurement, the sheet says so.
- **An X1 or O1 with a new certificate says that it wants to be paired again,** rather than that it doesn't answer. A camera without a calibration, and a photo without the test cross, say what to do too.
- **A template keeps its last state** where the disk is full as you save it anew.
- **Settings and materials stay** where a virus scanner or a backup holds their file for a moment as Promptline starts.
- **Build in SolidCraft says why it built nothing** in the language of the window.
- **Many tools in one call:** the answers of `run_tools` stay short enough for the agent to read all of them.

### Fixed

- **Raster engraving of shapes:** shapes on a layer that engraves in raster now reach xTool Studio as pictures, each colour as dark as it is drawn, gradients too. Before, they went there as outlines without a fill.
- **Prints on the C1:** a filled shape on a layer that prints and cuts, or prints in raster, is printed filled, no longer as its outline alone. On the C1 and the O1, a line keeps its own colour over the fill and is as wide as it is drawn, and a gradient prints as a gradient instead of one flat colour.
- **Nothing in the job by accident:** what the machine makes nothing of, such as a picture on a layer that cuts, or a print on the X1, is switched off in the file for xTool Studio, instead of going there without a process, as a new object.
- **Laser modules:** after you choose another module of the X1 in the settings, *Open in xTool Studio* writes a new file for a drawing that didn't change, instead of opening the file for the module before again. A file that an older Promptline wrote isn't opened again either.
- **Vinyl:** a shape that had a process of its own, such as a print, is cut with the others by *Vinyl in Colours…*.
- **Projects of xTool Studio that you open or import:** what is hidden there stays hidden and out of the next job; a picture engraved in greys or dot by dot stays so; a print keeps the colours and the width of its lines; and Promptline says where xTool Studio inverted or adjusted a picture, which it takes as it came. Projects of more than 120,000 objects open, a file that would fill the memory is refused with a reason, and a component that contains itself is left out and named.

### Performance

- Closing a tab frees the memory of its pictures, up to 192 MB.
- Zoomed in, the material preview of a large drawing draws only what the window shows, as the drawing itself does.
- **Texts along a curve in a font of the project:** each step decoded the whole font again for each such text, some 5 ms for a font of 9 MB; now it takes none.

## [1.49.0](https://github.com/Dennis-Otto/promptline/compare/v1.48.0...v1.49.0) (2026-12-22)

### Features

- **Test your devices, step by step:** *Test My Devices…*, in the sheet *xTool devices* and in the search of the commands, leads you through a test of everything that hasn't run on a real X1, C1 or O1 yet. Each step says in large words what to do and what to look at, has the button that runs it, and takes *Works*, *Doesn't Work* or *Skip* with a line for what you saw. The tests that only look come first, then those in which a device moves, last those that cut or print. Promptline draws the test designs itself, a file for each blade of the C1 among them. Nothing moves without the question that you know, and you start each job yourself.
- **The mark *Experimental* goes once you tested it:** a test that passed takes the mark away from its function on your computer, and one that failed says so there. The results stay on your computer; a report without serial numbers and addresses goes onto the clipboard or into a file, and the chat can look at what failed.
- **The tests on the phone:** while the computer shows a step, a paired phone shows it as well, with its answers, so that you can answer at the machine.
- **A 3D model becomes a kit for the laser.** Drop an STL, 3MF, OBJ, AMF, PLY or GLB onto the window, choose *3D Model in Flat Parts…* in the *+* menu, or send the file to the chat: Promptline takes the model apart, lays the parts onto plates, nested, and puts them together again in the 3D view, all in one step. So a model that Claude built in its app, or one from a CAD app, comes out of plywood or acrylic.
- Boards come out as they are, with their names, their holes and what is carved into them. A box in one piece and boards that run through each other get fingers, tabs in slots and half slots where they meet. A vase, a bowl or an animal comes apart into layers of your material, with the line where the next layer stands, letters that it hides, and holes for pins where you ask for them.
- The model comes as large as you ask, or so large that its boards are as thick as your material and its own joints fit. What the laser doesn't cut, such as an axle, is named with its size to buy, and boards of another thickness lie on a plate of their own.
- **The chat knows the history:** ask the chat what it changed, or have it go back, such as *take back everything after the box*: it reads the steps with what each did and who made it, and takes several back or brings them back at once. A step of your own never goes with those of the agent by the way; the chat asks you first.
- **From a sentence to a kit:** ask the chat for a birdhouse, a shelf, an organizer or a house for dolls, and it comes in one step: boards with fingers at the corners, tabs in slots and half slots where they cross, nested on the plates and together in the 3D view. *Make it 2 cm higher* puts the new piece in the place of the old one. Until now the chat worked out every finger and slot itself. A spice rack for twelve jars now takes Codex about 40 seconds instead of 90, and its joints fit exactly, also where three boards meet.
- **Animals and bowls in layers, from words:** the chat describes a round body as soft shapes, and it comes as layers of your material, each with the line where the next one stands and holes for pins where you ask for them.
- **A 3D model fits the sheet that you have.** A box drawn for 3 mm comes out of your 5 mm plywood as large as it was drawn: its boards become as thick as your material, and Promptline makes their fingers, tabs and slots anew. The outside keeps its size, and a board between others keeps its middle. *Fit the joints to the sheet* in the sheet of *3D Model in Flat Parts…* turns it off, `keep` in the chat; *Size: By its boards* still makes the whole model larger or smaller instead.
- **Parts of several thicknesses in one kit.** A base of 5 mm under walls of 3 mm, or a front of 2 mm acrylic in a wooden box, now stands in the 3D view as it will be built. Select a placed part and type into *Thickness in 3D* in the inspector, or tell the chat that a plate is cut from 5 mm. *Assemble in 3D* and the chat put such kits together by themselves: a slot takes the part that is as thick as the slot is wide.
- The thickness goes with the part when you nest it, move it to another plate or assemble the kit again. The assembly guide names it beside the size of each part, and product pictures, SolidCraft, part letters and the check of what fits follow it.
- **A 3D model of several sheets stands whole.** The boards of another thickness that *3D Model in Flat Parts…* lays onto a plate of their own now stand in the 3D view and go into the guide with all the others.
- The check says where the laser would cut thicker or thinner parts with the values for another thickness, and a quote says which plates it reckons at the price of a material of another thickness.
- **Which phone is which:** the list of paired phones in *File > Phone…* says when each phone was last used, or that its page is open now, so that you take the right one of two iPhones off the list.
- **The chat uses the web.** Send it a link or ask it to look something up, such as the measures of a device or how large the hole of a nest box has to be: it searches, reads what it finds and names its source. It also looks something up by itself where a fact decides the design and it isn't sure of it. The search is that of your Claude Code or Codex, on your own plan, without a key.
- **More of a link than its text:** the pictures of a page, its drawings as SVG, its PDFs and its models of 3D come into the chat as files, which it places, traces or takes apart. It follows the links of a page, and reads pages that only a browser shows, such as many shops.
- **On your terms:** the chat shows what it searches for and which site it reads. It opens only addresses that you, a search or a page gave it, never anything in your home network, and *Assistant uses the web* in the settings turns it off.
- **Cups, tumblers and rings on the X1:** *X1 · Rotary* in the inspector of the artboard, or the chat, makes the artboard the surface of a cup on the rotary attachment RA3 of the X1, upright as the cup stands, as for the O1. You say how the RA3 holds it, by its jaws from outside or inside or on its rollers, and which end lies at the motor; *Open in xTool Studio* then opens the design turned the right way, in the mode of the chuck or of the rollers, where Studio measures the cup. The check warns of a cup that the RA3 doesn't hold and of what doesn't work on its rollers, such as the CO₂ module, and a cup drawn for the O1 comes along with one click. It is experimental: no X1 has engraved from it yet, and the documentation says what to look at first.

### Bug fixes

- **Findings across devices:** the chat can leave one as it is, such as a print that stands higher than the X1 likes to cut over, where it called its key unknown before and only the window could.
- **A divider that went missing:** a tray in one piece whose dividers lie nearly in one plane lost one of them where the model stood at an angle in its file. It comes with all of them now.
- **Dividers that cross on a floor** get half a slot each, as an egg crate has them. One of them was cut through almost to its top before.
- **A tip that breaks off:** where a wall slopes at a joint, what is left of it there next to nothing high goes with the joint.
- The line that says how many edges of a 3D model got fingers counts each edge once, also where another board runs through it.
- **Fingers and tabs of a 3D model:** without *Fingers and tabs*, boards really end at each other, to glue; the switch did nothing before.
- **STL files of a kit with its joints:** boards whose fingers touch come apart in a file without names too, however the kit stands in it, where some lost a face before.
- **Boards that go through another:** a board that sticks out on both sides of a wall goes through a whole slot of it, where both got half a slot that nobody could put together.
- **Pictures that didn't come:** where only some of the pictures that you asked for come, as where the picture model refuses one, the chat says how many are missing and why. Before, there were just fewer of them. The agent learns it too.
- **Why the OpenAI API made no picture:** a key that it doesn't take, credit used up and too many requests each say what to do. The chat blamed the rules of the picture model for them, and for a computer without a connection as well. It no longer keeps the first and last characters of a key that OpenAI refused.
- **What a picture cost counts** towards the month also where the picture came but couldn't be saved, as on a full disk, and a refusal that OpenRouter sends late says its reason.
- **The phone that you use stays paired:** an eleventh phone takes the place of the one longest unused, no longer of the one paired first. A crash or a power cut can't empty the list of paired phones any more.
- **The page of the phone:** Promptline takes only requests in the form in which its own page sends them.
- **Papercraft on a full drawing:** where a drawing has no plates left for all the sheets of a paper model, Promptline says so and changes nothing. Before, it laid the pieces across the other plates and said that all was well.
- **The push through Home Assistant** says why it didn't go through, such as a name that isn't found, not only *fetch failed*.
- **Large cups and crystals:** the check no longer says that a design reaches beyond the working area on a cup of more than 100 mm or a crystal larger than 50 × 80 mm, where it lies well within the artboard.
- **Photo of the bed under a cup:** a photo or a scan of the flat bed goes as you lay the artboard round a cup, where it stayed under the drawing before and the check held the design to its material.

### Performance

- **Large projects open several times faster, and you can work at once.** The drawing builds up on the canvas while it loads, and clicks, zooms and edits answer meanwhile. A project of 10,000 parts and 45 pictures shows after 0.6 instead of 2.3 seconds and is complete after 1.2 seconds, one of twice the size after 1.1 instead of 5.3 seconds; on a slow computer, 1.4 instead of 6.4 seconds. The window no longer stands still for seconds meanwhile.
- **Drawings with rounded corners and circles are read faster**, also when you import them or an agent draws them: Promptline reads their arcs itself, to the very same shapes.
- **Without a graphics card**, or where the system took it away, the canvas follows a drag and a selection in a large drawing without a delay of a tenth of a second for each frame.
- **Codex answers sooner.** It looked up how to call each tool of Promptline before it used it, which was one of its steps in five. It now knows the common ones from the start: the first drawing of a chat, such as a box with a name on its lid, takes about 40 seconds instead of 65.
- **A chat with Claude has three times the room.** Every message took all of Promptline's more than 200 tools with it, about 155,000 tokens, more than half of what Claude keeps in mind. Now the common ones come at once and Claude looks up the rest as it needs them, so that a chat starts with about 53,000. Long chats remember more before they are summed up, and your plan lasts longer.

## [1.48.0](https://github.com/Dennis-Otto/promptline/compare/v1.47.0...v1.48.0) (2026-12-22)

### Features

- The check finds a text or a small shape that the laser burns over the edge of its part, into the slots of a finger joint or over a hole, where the cut takes a piece of it away, such as words too near to the edge of a lid. Patterns, areas with a bleed, pictures, prints and marks across several parts stay out.
- **A guide for each task.** The website has pages for your first project, working by hand with every keyboard shortcut, pictures, the design in 3D and what to do when something goes wrong, and an overview of all that Promptline does.
- An assembly guide of many steps has chapters, such as *Undercarriage*, *Wheels* and *Cabin*: the
  cover shows each with the piece as its steps leave it, and a heading stands before its first step.
- A small part of a step, as a hinge or a steering wheel, shows large as well, in a circle beside the
  picture of the step.
- Of many parts of one shape, as the 24 profiles of a tyre, the picture lifts one with its arrow and
  shows the others in their places, instead of a tangle of arrows.
- A step looks from where it shows its parts, where the chat asked for a side that shows only their
  edges.

### Bug fixes

- An axle through two walls turns with one hinge on either wall. Before, the check missed a joint at the other wall and called its hole loose, and every view and guide in 3D waited for it.
- *Assemble in 3D* and `assemble_parts` put a part on that one finger alone doesn't hold once another part holds it as well. Before, such a kit stood on its edge or stayed in pieces.
- Parts that differ only in where their slots, notches or holes sit get letters of their own. Before, two walls whose slots sat 10 mm apart got the same letter, and the assembly guide showed one of them as *2×*, so that one glued in the wrong one.
- A wheel that stands turned on the floor no longer counts as below it, the size of a 3D model is that of its parts and not of the boxes round turned ones, and a hinge, a latch or a lock that nesting turned by some degrees stands on the floor: a latch floated 23 mm above it.
- *Assemble in 3D* lays many single parts in rows. Hundreds in one row lay more than 100 m apart, and the step failed.
- A part that you made longer to its left or its top in SolidCraft stays where it is in the assembly when its new outline is taken over. It moved by as much before, with all its slots.
- A part named *Transparent window*, *Latest lid* or *Spare wheel* belongs to the assembled piece. It stayed out as a test or a spare, as its name has such a word in it, and nothing said so.
- The thickness of a material such as *Sperrholz 600 x 400 mm, 3 mm* is 3 mm, no longer 400.
- Two parts named *Wall* beside one named *Wall (2)* keep apart in SolidCraft.
- The turntable of an exploded product has its shadow under the lowest part, no longer among the parts.
- Papercraft makes the paper round a large design again: with some tens of thousands of points it said "Maximum call stack size exceeded".
- A 3MF of more than about 39,000 triangles, as a slicer writes them, comes into a crystal and into papercraft again, and papercraft takes models of up to 500,000 triangles, as it says: both said "Maximum call stack size exceeded".
- A solid that the chat builds of shapes, such as a bear or an outline with a depth, comes out of the crystal as large as you asked for. **It was engraved too small before:** where its shapes were joined softly, turned, or drawn from a corner, its frame was wider than the body in it, so that a plate asked for 40 mm wide came out 20 mm wide, and a bear about a sixth too small. A solid of an older drawing stays as it is; have the chat make it anew, or turn it, and its frame fits its body.
- A model without a back, such as a relief or the scan of a face, shows its surface in the crystal, and the chat says that it is open. It made no points before, and nothing said why.
- A PLY whose header has an umlaut, such as the name of its maker, can be read.
- Papercraft finds the pictures of an OBJ whose names have spaces, and keeps materials such as *Paint#1* and *Paint#2* apart.
- A step of an assembly guide that puts in a part covered on every side, such as a filler between two plates, shows it from a corner above, through what covers it. It showed the piece from below, without the part.
- The animation of the assembly brings in each of many alike parts that come together, such as ten staves, instead of one of them.
- The discs and the bar of a number lock go up with the lid that it stands on, in the 3D view, in product pictures and in guides. They stayed in the air where the lid had been.
- The file `.mtl` of an OBJ goes with a message of the chat, so that papercraft of the model has its colours. The chat refused it.
- A paper model of one piece stays one: its outline, its folds, its numbers and its print lie on each other. *Papercraft…* laid them each on its own, so that folds lay beside the piece and the colours 1 mm off.
- The material preview shows the grain of wood on every plate and on each variant, not on the first plate alone.
- **A new shape or text goes onto a layer that shows.** In the sample project, and wherever the top layer is hidden, it went onto that one and vanished as soon as it was drawn.
- **More tabs than fit into the title bar** scroll in their row, and the + stays at its end. In a narrow window or with many projects open they ran on under the buttons beside them, so that a click on the + zoomed instead. The wheel over the tabs goes along them, and the tab chosen comes into view.
- **A group becomes one sticker.** *Sticker* and `make_sticker` cut one contour round all shapes of a group. Each shape got a contour of its own before, which cut through the print of the others. Shapes of no group so near each other that their contours would meet share one as well.
- **The check no longer warns of what the C1 prints as if its blade followed it.** Papercraft with printed colours came with four kinds of warnings for a faultless design: faces that share an edge, that cross, that are too fine and that are open. The ink of the C1 prints them, and the blade cuts the layer that cuts, as on the O1. The time of such a job no longer counts a cut round each print either.
- A straight slit in a part, as between two tabs of a paper model, or a perforated fold, is no open path to cut any more. An outline that doesn't close and the sides of a hole that aren't joined still are.
- **The discs of a number lock have a letter for each digit.** `label_parts` scored the same letter on all discs of a lock, and the assembly guide counted them as copies, though each has its notch at another digit: with two of them swapped, the lock opens at another code. Now only discs of the same digit share a letter, and each says its place and its digit in its name, such as *disc 2 for digit 7*. The same goes for all parts of one outline with something else engraved, scored or printed on them. A lock whose letters were scored before needs them scored again before it is cut.
- The chat knows all that a lid of a 3D model moves, such as the discs and the bar of a number lock that stands on it. It was told of the parts glued on the lid alone.
- Words that the assistant sets in italics show in italics, in the window and on the phone. They stood between asterisks.
- *Fit the Artboard* shows the drafts B and C as well while there are some, as it shows all plates, and so does a project opened with drafts. They lay out of sight beside the artboard.
- The width in the inspector shows whole at the usual width of the sidebar. The chain that keeps the proportions covered its last digit, such as that of 136.1.
- The check, the plates, the devices and the sheets say *1 open path* and *2 parts*, no longer *1 open path(s)* and *2 part(s)*, in English and in German.
- Vinyl never goes to a laser unseen: *Vinyl…* and `make_vinyl` go by the machine of the plate that the design lies on, not by the artboard's, and refuse a plate of the X1, as vinyl is PVC, which gives off chlorine under a laser. The plates of further colours are made on the same machine. The check names vinyl on a plate that a laser cuts as an error, also where the machine of the plate was changed later.
- **Stop** in the chat really stops: what the agent still had running, such as shapes that the window combines, a picture that is cut out or a run of many changes, no longer lands in the drawing afterwards, and never in the project of another tab that you opened meanwhile. A run of many changes that was stopped is taken back whole, and "take back" under an answer works after Stop too.
- What you change while the agent waits for the window stays: a part that you moved no longer gets its contour or its sticker where it had been, and a picture that you cropped not its old pixels back. The agent makes the call again of the object as it is now.
- A CSV of names or orders that Excel saved with a German Windows keeps its umlauts in the chat too: *Müller* was engraved with a question mark in place of its *ü*. A name with a comma in quotes, such as "Müller, Anna", stays one name.
- A layer deleted with its objects takes their groups with it. Their names stayed taken, so that the agent couldn't draw a part again under its name.
- Registration marks lie at the corners of the plate that the window shows, not always on the first, from the menu and in the chat, which may name another plate; `sticker_from_picture` puts them on the plate of its sticker.
- What you lock, such as the outline of your material, stays where it is in the chat too: the agent can't change or delete it, nor a layer with it, unless it unlocks it first, and nesting lays the parts around it rather than moving it as a part.
- The agent can draw a layer, its parts and its power or kerf in one go: `update_layer` and `move_layer` take a layer by its name, as every other tool does, where a new layer's id isn't known yet.
- The agent can't draw a gear or another part over an outline of yours any more, and a number that a part doesn't have, such as a misspelt one, is refused rather than ignored.
- An outline that the agent draws anew for a polygon, a star or a part stays: the next change of a field or a parameter drew the old shape again over it. New words and a turn in one call turn a text about its new middle.
- Shapes that the agent names alike take numbers, *Hole*, *Hole 2* and on, so that it finds each by its name; a plate whose name is a number, such as *200*, is found by it; a misspelt number of slits or corners is refused at once instead of holding the app for seconds.
- Where the agent sets the mat, the cutter and the state of a step at once and one of them is refused, nothing of it changes, and one undo takes all of it back.
- The agent of the chat reads all of Promptline's rules. Claude Code cut them after the first six of 43, and Codex showed its model only the first line, so that it didn't know, among others, that you choose among new pictures, that what runs here on the computer comes before a paid model, or how a guide is made. The long descriptions of tools such as `place_parts` and `generate_pictures` come whole too.
- New pictures made from an engraved picture, its text read, a sticker, a vector drawing or a model of 3D of it start from the picture as it came, no longer from the black and white dots that the laser burns.
- Several calls of the agent in one, `run_tools`, no longer take what they can't take back: when a later call failed, the measured offset between two devices, the laser modules, the rubber of a stamp in the library, a guide in the chat or a step opened in xTool Studio stayed, while the agent read that nothing had changed. The offset, given again, counted twice.
- `count_fits` finds no room where its margin takes all of the artboard; it laid copies up to the edge.
- `assemble_parts` with SolidCraft assembles nothing where SolidCraft is busy, as its refusal says, instead of a step that the agent didn't know of.
- A model of 3D in a crystal that you turned on the canvas keeps that turn when the agent shows another side of it.
- A sticker that the agent makes of a picture is one step, which one undo takes back, with its cut line and its marks.
- An MCP client can't take the name of an agent of the chat, such as Claude Code: its steps were taken back with an answer of the chat.
- A photo, a scan or a series of the X1, the C1 or the O1 no longer lands in another project or under another plate when you change the tab or the plate while it runs: the project stays open until it is there, and the bar above the canvas says why.
- *Place on blanks* and the other series of the O1 take the drawing as it is once the blanks are found, and say in the language of the window where it changed while the prints went into place.
- A photo and the live video of the X1's overview camera, and the alignment of the camera, lie right where the bed of the X1 stands raised, so that a design no longer lands beside its material there.
- Where the connection to the X1 breaks off during a measurement, Promptline says that the bed may still stand raised and what lowers it.
- Aligning the camera of the X1 no longer loses a pairing that the X1 renewed in the meantime, and a device that you unpair while it works stays unpaired.
- An X1 or an O1 that takes the connection but never answers no longer stays busy until Promptline starts again: after some seconds the window says that it doesn't answer, and you can try again.
- On a Linux without a keyring, a paired X1, O1 or C1 works until Promptline closes, instead of asking to be paired again at once.
- Before a scan starts, Promptline looks once more after your answer: a mat taken out of the C1, a job that it began, a lid of the O1 opened or its board changed in the meantime no longer goes unnoticed.
- A connection to the C1 that breaks off while it sends its scan now says so, instead of "Promptline couldn't finish this: aborted".
- Another X1 paired in place of the first starts with its own alignment instead of the one that the test cross found for the first.
- *Print onto cut parts* lays the print of a tag, a ring or a plate with screw holes as the part was cut. Before, a part that looks the same turned round took its print turned at random or, where Promptline took it for turned over, none at all. *Place on blanks* no longer turns a design on such blanks either.
- Parts larger than some 7 cm that touch each other on the O1's board are told apart again, instead of ending with "Maximum call stack size exceeded".
- A sheet nearly as large as the board of the O1 is found exactly again where the board has print beside it. Before, its outline could reach up to that print and came out as one uneven curve.
- A blank on the O1's board of which only a hole shows is no longer taken for a blank as small as that hole.
- *Change only this* on a picture without a background no longer leaves a dark fringe around the new part.
- The process *Raster* and the *Distance* from a point were named in German in the English app, and in English in the German one. The German app names the artboard *Arbeitsfläche* and the canvas around it *Zeichenfläche* everywhere, and texts on the X1, on *Remove Background* and on the picture models are right again.
- On a Mac, ⌘ with the wheel zooms the canvas, as the sheet of the shortcuts says.
- A sketch with more than 60 texts and dimensions no longer keeps its message from being sent; the picture still shows them all.
- *Weiches Leder* is taken for leather, not for oak, when a picture is made in a style.
- An assembly guide in German writes the sizes of small parts with a comma.
- The material preview and the product pictures burn an engraving in greys as deep as each colour is dark and keep its gradients: day, twilight and night of the sample project show as three tones, where every grey burned as dark as the laser can.
- A material test and a kerf test no longer land on the design: they lie in the largest free area of the plate shown, and on a new plate where that has no room for them.
- The chat follows to its end when the row under a finished answer gets its buttons: *Undo This Answer's Changes* no longer comes out of sight.
- The names in the panels *Features* and *History* stand at the left below each other, where they were centred, so that the indents of the features show what hangs on what.
- The field for the IP address of a device and the code of a number lock have no arrows up and down any more, which turned a half typed address into another number and lost the first 0 of a code.
- The price in the inspector names the markup, so that its rows add up to the total.
- The hints on the material test put *Save as Preset…* in quotation marks, instead of a sentence that ends in four dots.
- The sample project has English names in an English window, such as *Dial*, *Wheel 80* and the parameters *Module*, *Arbor* and *Thickness*, where all of them were German; in German it stays as it was.
- **Copies keep to their copies.** Duplicate, paste, repeat, *How many more fit*, a jig, prints on blanks and a series put a label that stays in the middle of its plaque, a hole that follows a side, a text on a curve and a pinned point back onto the original, all of them on top of each other. Each now stays with the copy of what it belongs to; one copied without it stands where it was put.
- **A second paste lies beside the first.** Pasting twice laid the second copy exactly on the first, where it looked like one and was cut twice.
- **Break Apart takes shapes apart that only lie in each other's box**, as a star beside a crescent or a part in the notch of an L, and leaves a ring, which is one shape, as it is. The pieces of a helper or of an area kept free stay so, where they became lines to cut before, and keep their tabs; so does a text whose holes are filled.
- **Aligning one object keeps it on its plate.** Centred or lined up alone, an object on the second plate jumped onto the first; it now lines up on the plate that it lies on.
- **Aligning leaves locked objects where they are**, and lines the others up on them, in the window and in the chat.
- **A text on a curve stays in its place when both are moved together.** It slid along the curve a little with every drag. A text along a plaque runs round its outer edge, not round a small hole in it.
- **Low boxes fit together.** The walls of a box whose inside is lower than two thicknesses, such as a tray of 5 mm in 3 mm plywood, and any box with fingers narrower than its material, had corners whose cuts crossed each other. Low walls now meet edge to edge at the corners and stand on the fingers of the bottom; fingers narrower than the material are refused, with the least width.
- **The check measures arcs and curves as far as they reach.** A plate with round corners, a circle or an alignment mark near an edge was reported off the artboard, by up to the radius of its arcs, and the chat aligned such a part that far off. Path data as Lucide writes it, with the flags of its arcs together, had no size at all, so that nothing said that it lies off the artboard or is open.
- **A straight cut is no longer called a part smaller than 0.5 mm**, and a finding about a device, such as material too thick for the C1's mat, stays let stand when the design moves.
- **A path keeps its constraints when it is scaled.** Its fixed lengths and pinned points kept their old numbers, and the next change of a point pulled the path out of shape.
- **The import of DXF takes more files as they are.** Files of thousands of arcs or of very long polylines failed with an error of the program. Slots and circles drawn as polylines lay half off the artboard, parts mirrored in the program of CAD lay in the wrong place, lines that take the colour of their layer came in black, and empty lines at the end made a file no DXF.
- **The time and the price of what the C1 cuts go by the speed of its tools, and so are higher than before.** Promptline reckoned every line at 200 mm/s, the speed of the blade between its lines. It now takes the speed and the passes that the job says: 50 mm/s for the fine-point blade, 20 for the deep one, unless the layer has its own, so that a price of the C1 comes out up to four times as high, and more for slower tools. The ink of a path of several shapes no longer depends on the way that they are drawn.
- A part with holding tabs and a hole too small for them no longer goes missing from the file for xTool Studio and from the DXF: the small hole is cut whole, and the part keeps its tabs.
- A jig for blanks whose top lies lower in the middle, such as the head of a cat, a heart or a letter V, has their pockets again, no longer round holes of 10 mm.
- The prints in the pockets of a jig and on equal blanks are all as large: some came out a tenth smaller than the others.
- Construction lines that are joined stay a construction line: they became a line that the laser cuts.
- The template for a cap no longer cuts the base of its notch twice.
- A gradient on a traced picture of very many points no longer breaks the canvas and the export as SVG.
- Upright photos of a phone come in upright: they were squeezed into a lying frame, on the canvas and in the engraving.
- Objects placed in the free space keep off the areas kept free, such as a clamp, where the check then found them.
- *Place* of how many more fit lays the copies on the plate that the part lies on, no longer all on the first.
- A formula such as `max(10,5)`, which took the comma for a decimal comma and gave 10.5, is refused with the semicolon that parts its values, and the window says why a formula is refused in German too.
- After *Order the cuts inside out*, a box and a kit still take a measured kerf, keep the outline of each panel under its name when their numbers change, and go together in 3D as before.
- An object that follows an ellipse stays where it is dropped beside it, where it jumped along the ellipse.
- The words on a card or an envelope stay in the middle of its front when its size or its fold changes, smaller where they no longer fit: they stayed where the front was, even beside the card.
- A tag that stands upright, higher than wide, has its hole in the middle at its top, where it lay outside the tag.
- A text made much larger on the canvas goes into the DXF and the file for xTool Studio with smooth curves, no longer in lines of several mm.
- *Clean Up Paths* keeps the outline that cuts a part out beside an engraving of the same shape, and every module of a QR code drawn as squares: it took them for lines drawn twice. It leaves locked paths alone, and no longer stops with an error where a circle touches the corner of a line.
- The inspector and *measure* say that two parts overlap where one lies on a plaque with a frame engraved on it: they gave a distance.
- What goes into the free space of a plate that is made on another machine than the artboard, such as the board of the O1 in a project for the X1, lands on that plate, and *measure* tells its free rest: both took the size of the artboard.
- A PDF with a path of thousands of curves, such as a traced picture or a map, comes in, where the import stopped with "Maximum call stack size exceeded".
- *Align to print* finds photos that fill their frame, also on a light board, where it said that the scan shows nothing like them, and no longer tells a residual where they lie exactly. It takes about half the time.
- The check no longer says of every PNG on transfer paper for light fabric that it can't be mirrored: the window and the chat checked without its pixels.
- A shape whose gradient was taken away no longer looks burnt all over in the preview on the material.
- Choosing a material without a kerf takes the kerf of the material before away from the layers that cut, which the export made up for.
- A preset named like the id of another, such as *Preset-2*, no longer makes that one vanish from the library.
- Removing an empty plate, or giving a plate a back, takes along which device cuts each plate and which steps are done: before, a print to cut on the C1 went to the X1 once a plate before it was removed, and the plate that slid into its place went to the C1. The engravings of the backs in the 3D view move along too.
- Nesting leaves the parts of a plate of two sides where they are, with the engravings of their back, and says so: before, it laid them onto another plate, and the back was engraved where nothing lay any more. The same goes for a design on such a plate that you personalise for a list of names: its copies are nested, the design stays.
- Nesting no longer gives up where the first plate has no room: parts too large for the piece of material that the camera found, or for the working area of the first machine, go onto the next plate that takes them.
- The frame that finds the blank of a plate of two sides stays on the plate: round a blank at its edge, it lay 1 mm outside the working area of the machine.
- The price in the inspector and of `estimate_price` no longer charges the space between the plates: it took one box around the parts of all plates. A design on several plates gets cheaper, a part of 300 × 200 mm on each of two plates by a third, on six plates by more than half; a design on one plate costs what it did.
- A quote charges the blank of a design engraved on both sides once: it charged the back a second blank, so that a slate coaster of 4 € counted 8 € of material. The time of both sides stays in it.
- A quote reads the assembly time of a guide such as *1:30 h* as 90 minutes, not as 30 hours of work, and also *1 h 30*, *1½ h* and *30 min to 1 h*.
- A row whose first cell is empty, copied from a spreadsheet, keeps its columns in a series of names: its second cell, such as a date, was engraved as the name.
- The copies of a series, of an order and on the pieces of the bed stay where they were laid when a parameter changes, also where the place of the design is a formula: they all jumped onto the first.
- A picture with a clear background keeps its edge when it is made larger, smaller or sharp: a dark line grew round what was cut out, which the laser engraved and the O1 printed.
- The single-line fonts draw ’ ‘ ‚ „ … and ẞ, which phones, macOS and Word type by themselves: *Anna’s* lost its apostrophe and *„Café“* its first quotation mark.
- A picture on a plate of the O1 in a drawing for the X1 is judged by what the O1 needs, 300 dpi, so that one too coarse to print is warned of.
- A PDF of far too many paths says so, rather than *Maximum call stack size exceeded*.
- **A kiss cut stays a kiss cut.** A project of the C1 opened from xTool Studio put kiss cuts and die cuts onto one layer, and sent back to xTool Studio it cut every sticker through its backing. Each now comes onto a layer of its own with its cut, and with the tool of the C1 and its values, such as the deep-point blade or the hot foil pen. Inks of the O1 that Promptline doesn't take over, such as varnish alone, are named.
- **A template is cut as it was saved.** Put into another drawing, a sticker sheet went onto the first layer that cuts: its kiss cuts went through the backing, and heat transfer vinyl was no longer mirrored. It now goes only onto a layer that cuts it alike, else onto one of its own.
- **A template and a variant keep their alignment marks.** The marks of the copy still framed the objects of the original, so laying the cut onto the print by its marks moved other lines than the cut of the design. The depth map of a relief stays with its picture as well.
- **Scaled curves are cut round.** A text made larger by its handles, or a drawing whose file scales it, went to xTool Studio and into a DXF as a polygon with visible corners, a circle of 40 mm as few as six. Its curves are now within 0.02 mm at any size.
- **Stickers of a sheet stay in their places.** A print kept in the middle of the contour of its sticker jumped onto the next shape drawn, and one kept in the middle of a shape beside the sticker went there with every copy.
- **Very long outlines are smoothed, set onto a sticker sheet and sent to xTool Studio**, where one of some metres with fine detail, or of more than a hundred thousand points, failed with an error of the computer.
- **Pictures reach xTool Studio at their exact size.** A large picture of many pixels, such as a print of 330 mm for the O1, was up to 0.3 mm smaller or larger there than the line that cuts it out.
- **Middle lines keep the dots.** Handwriting vectorized as middle lines lost the dots of ä, ö, ü and i and every full stop. Each is now a small circle.
- **An SVG comes in at its true size.** Shapes measured in mm or %, such as a rectangle 80mm wide, came in as pixels, a quarter as large; drawings whose transform makes them very small or very large came in up to a tenth too large, or as nothing; a drawing inside another, and one of other proportions than its page, now lie where a browser shows them.
- **Every colour of an SVG is read**, by all names of CSS, with a transparency or by its hue. A line in *tomato* or *brown* came in invisible.
- **You hear when a font lacks a letter.** Inter has no *Ł*, *ř* or *→* and drew an empty box in their place, which the laser engraved, without a word. The inspector now says beside the text which letters its font lacks, and the chat hears it with its answer.
- **A tab or a narrow space in a text no longer draws a box**, and two lines on an arc as small as they are apart no longer make the text vanish.
- **A stretched path stays stretched.** Where a side was kept at a length, the next point moved put the path back to its old size.
- **Turning a shape keeps its size.** Each turn made it a hair smaller, a plate of 300 mm by 0.14 mm in a full round of steps of 15°.
- **A row spread along a side is even** to a thousandth of a mm. Holes along a side of 600 mm were up to 0.4 mm nearer or farther apart than the others.
- **A path that an SVG draws on after closing it keeps its shape** in xTool Studio and as a DXF.
- **Parts and holes come out in their size again.** The files for xTool Studio, SVG and DXF make up for the kerf of the laser on the right side of each line: a part grows by half the kerf all round, and each hole in it shrinks by it, also a hole drawn as a shape of its own, such as the bore of a wheel. Holes that ran the same way round as their part were missing in the file, so that the laser didn't cut them, and holes of their own came out larger by twice the kerf.
- **Holding tabs stay in the files for the laser.** A layer with a kerf, as every material sets one, lost the tabs of its parts in the file, so that the laser cut them loose.
- A hole narrower than the cut stays as it is drawn rather than going missing, and the kerf comb of the parts keeps its slots as drawn, so that it tells the kerf.
- Exporting or opening some objects alone keeps their holes holes.
- **A click takes what lies under the pointer.** A contour or a ring of ticks drawn as a path took every click in its box, so that nothing in it could be picked: in the sample project, half of the clicks on a line took another shape. A path is now picked by its line and its fill, and inside it only where nothing else lies. A flat ellipse and an enlarged text no longer take clicks far beside them.
- **The arrow keys and a drag move a selection as one.** Each object was put onto a tenth of a millimetre by itself, so that a hole in the middle of its part no longer sat in its middle after one press of an arrow key. A step of less than 0.05 mm in the settings now moves as far as it says, and so does a place typed in the inspector.
- Shapes united in a variant stay in that variant, helpers united stay a helper rather than being cut, and a part keeps its holding tabs when it is united with another. The same goes for contours, outlined strokes, joined letters and the bridges of a stencil.
- A stamp made of a group takes the empty group away.
- A double click on a side of a path adds the point where it was clicked, on a side of any length and at any zoom. On long sides it landed up to a tenth of the side away, or nothing happened.
- The grid reaches the right edge of the X1's working area at any zoom, where it ended at 400 mm once its lines lay 0.1 mm apart, and the grid of a plate for another machine ends at the edge of its sheet.
- A text that Tesseract can't read, as without its language data, says why at once. The chat waited five minutes, and the window said that its canvas couldn't start.
- The crystal in 3D shows again by itself after the graphics card started again.
- **A template, a variant and a sticker sheet keep what is pinned together.** A line pinned on the corner of another shape stayed pinned on that of the original, so that the copy was pulled out of shape. It is now pinned on the copy; and a text saved in a template without the curve that it ran along stands where it stood.
- **An object put into a variant alone goes there.** A label in the middle of a plaque, or a text on a curve, jumped back onto the plaque or the curve of the first variant.
- **A copied design keeps its alignment marks.** The X1 or the C1 left the print of the original out, but not that of a duplicate or a repeat, or of a copy laid onto a blank, and the marks of the copy were only shapes that the O1 printed. Each copy now has its own marks, and where a plate prints several designs, one set of marks round all of them takes their place.
- **The copy of a relief keeps its depth map**, laid onto blanks, repeated, duplicated or as a series; it had none, and the original took the one of the copy.
- Promptline shows among the graphics apps in the menu of Linux and in the applications of macOS, no longer among the utilities or the productivity apps.
- A part of an assembly guide can be a whole layer, by its name, as the chat was told.
- **Saving:** a project, the settings, the recipes, the library of materials and the saved keys are written whole or not at all. A crash, a full disk or a power cut while Promptline saves leaves the file as it was before, not half of it.
- **Saving on leaving:** what still changes while Promptline saves a project that you close is saved too.
- **After a crash:** the copy of the changes that weren't saved stays until you answered whether to restore it, also where you close the window or nobody answers for two minutes, and what comes back is kept again at once. A copy that you don't want back or that can't be read whole stays as `recovery-old.promptline` in the data of the app.
- **Broken data:** where Promptline can't read its settings, recipes, materials or keys, it says so once and keeps the broken file, instead of writing over it.
- **Tabs:** closing the window asks about the changes of every tab, also while an agent works in one of them; the changes of the others went without a question. Another tab chosen while a project opens, or while a tab closes, no longer loses its drawing.
- **Closing while Promptline works:** the window asks before it stops the agent, or pictures that are being made and may cost money. They were stopped without a word.
- **Updates:** *Restart* asks about unsaved changes before the installer starts. The installer ended Promptline while it still asked.
- **Quitting on macOS:** Cmd+Q quits Promptline also where it first asks about changes. Only the window closed then.
- **Another tab meanwhile:** a depth map, a model of 3D, the text of a picture or an alignment that is done after you went on to another tab waits for its own project and goes there. It went into the project that showed, where a model could even take the place of another picture.
- **Pictures in the background** come into the chat that asked for them, with what they cost, and fill their placeholder, also where you are in another tab when they are done.
- **A message that breaks off**, as where a file can't be written, says why, and the chat and the tabs go on. They stayed locked until Promptline started again.
- **Requests that run here:** Stop ends a line drawing, a background or a depth map that Promptline makes itself, and the tab stays until it is done. A depth map asked for in the chat is made here now, without the agent.
- **Taking back an answer** takes back all steps of the agent and none of yours, also where you undid or drew something while it worked.
- **New pictures after a restart** come below your message. The first ones of each start joined an old slideshow far up in the chat, and those past eight were in the chat nowhere.
- **Files that you sent in the chat** stay for the agent after a restart. They were deleted at each start, and a new sketch could take the place of an old one under the same path.
- **Redo** brings back all that a step led to, however often you undo and redo it: a picture brought to 500 pixels per inch had its old pixels again after the second redo.
- **A window that broke down** for good asks about unsaved changes in a message box of the system. It couldn't be closed.
- **Depth maps** say why there is none also where the disk is full or the step is refused; the bar stayed at work. A model that doesn't fit on the disk no longer blames the connection.
- **Signing in at Atomm:** its window no longer gets your drawing with each step, and a question of Promptline shows in its own window, where it waited unseen in that of Atomm before. Closing Promptline closes it too.
- **The chat counts as changes:** a project in which you only talked, or had pictures made, asks before it closes, and a crash leaves a copy of it. Its chat was lost without a word.
- **Opening while the agent works:** a project that you double-click or choose meanwhile opens once the agent is done, and the chat says so. Nothing happened before.
- **Offset between devices:** the second test of the offset between the O1 and the X1 or the C1 opens in a tab of its own in xTool Studio, named after the offset kept. xTool Studio showed the lines of the first test again where its tab was still open, so that the offset was added twice.
- **Paid pictures:** the monthly budget holds over a restart. Promptline forgot at every start what the month had cost already.
- *Save the files for xTool Studio* takes the pictures at their 500 PPI, where it took a picture that was still being brought to them as coarse as it came.
- Opening in xTool Studio, saving for it and exporting never take the drawing of another tab that you open while they wait: they stop and say so. Nor does a file that you import go into another tab.
- A part whose name has a line break or is very long opens in xTool Studio on its own, and files for xTool Studio that can't be made say why.
- Where Windows doesn't start xTool Studio, such as one set to run as an administrator, Promptline says so and names the file, rather than showing an error of the system and saying that it opened.
- The agent reads a page that you link to also where a script of the page holds a "<", which left it without a word, and an address in German quotes loads.
- New pictures that came are never lost, nor is what they cost, where one of them can't be saved or can't go to its place on the drawing.
- A request to OpenAI or Google for a picture ends after ten minutes where the connection stands still, and says so where the answer breaks off.
- A quote whose PDF can't be saved, such as over one that is still open in a viewer, says why.
- A picture that you delete while Promptline downloads the model that makes pictures sharp no longer stops the others from being made sharp, and the bar above the canvas goes.
- A malformed request from a device in your network can no longer bring up an error of Promptline or end it while phones may reach it: the port that opens Safari from the app on the home screen answers such a request with *not found*.
- A model that you changed in SolidCraft and saved is never written over by the next build: your file stays, the new model goes beside it, such as into `Box (2).sc`, and Promptline says so. The first build of a project from an older Promptline goes beside its file too, as Promptline can't tell whether you changed that one.
- Where you close SolidCraft while Promptline builds in it, the build ends and says so. Before, Promptline opened SolidCraft again, went on in an empty design and saved a model that lacked the parts built until then.
- **Stop** also works right after you sent a message, while the agent still starts, takes another model or loads the links of the message. Before, it was lost then, and the agent went through its whole turn and changed the drawing.
- Umlauts, dashes and emojis in long answers of the agents and their tools stay whole: some came as � before, where a long answer reached Promptline in parts.
- The chat no longer says that the agent doesn't answer, and offers to try again, while Claude Code still writes a large step, such as a whole drawing at once. It asks there after five minutes instead of one.
- Pairing a phone is safer: Promptline makes a code only while the sheet of the phone is open, says there at once when five wrong codes ended it, and makes the next one 20 seconds later. A page of another address or port can no longer use up the tries, nor write to the agent with the cookie of your phone.
- The page of a phone that goes off the list as an eleventh is paired ends at once. Before, it went on showing the chat and the drawing until its connection broke.
- Closing Promptline while Codex answers a message or makes pictures ends Codex too. Before, it went on in the background and used your quota.
- **Automatic** takes the strongest model also where a German message asks for something new with *bauen*, *entwerfen*, *Zeichnung* or *neuem*, such as "Kannst du mir ein Regal bauen?". Such a message went to the fast model before.
- A picture copied in another program pastes also after something was copied in Promptline, which came in its place. And a copy that is too large for the clipboard, such as several photos, pastes itself, not what was copied before it.
- A file of the chat that can't be saved, such as a guide over the PDF that is open in another program, says why, and its button stays for another try. It left the lasting message that the canvas couldn't start. Any other failure of the window shows in a note that goes again.
- A recipe of several messages ends where one of them is stopped, fails or runs into a limit, and the chat says how many weren't sent. It went on with the next one, so that each had to be stopped on its own.
- The objects that a message points to come back into the field with it where the agent didn't read it, as its words and files did.
- Cropping, choosing a side or a curve, a path of the pen and the measure end as another tab is chosen. They went on there and changed the object of the same number in the other drawing.
- Escape during a drag takes its guides and lengths off the canvas, and puts a point of a path back, which was moved all the same once the button was let go.
- Another tool chosen takes the handles, the points and the measure of the one before off the canvas, and the length measured off the status bar.
- A tab pressed and let go outside of the tab bar no longer sticks to the pointer.
- Each press of an arrow key moves the selection, however fast they come. In a large drawing, one pressed before the last was drawn got lost.
- The start page of a new tab lists the projects opened and saved since, and follows the language chosen, also in the sheet of the first start.
- A project opened in place of the empty drawing, or another machine chosen for it, shows its artboard as large as fits, where it kept the zoom of the empty one. The other tabs fit with the window as well as the first while their view isn't moved.
- *Close Tab*, *Close Other Tabs* and *Duplicate Tab* of the search with Ctrl+K act on the tab that shows, no longer on the one whose menu was opened last.
- An arrow key on the tab of a drawing goes to the next tab alone. It also nudged the selected object, and as the next drawing showed by then, it moved the object of the same number there.
- Enter presses the button that has the focus again, such as Save in the question about unsaved changes, where one shape is selected. It started to edit the points of the shape instead, and made a rectangle or a circle a path.
- The keys of a sheet stay in it. Escape closes it and leaves the selection as it is, and Delete, the arrow keys and the letters of the tools no longer act on the drawing behind it, nor do the arrow keys in the + menu or on the edge of the sidebar. A button that the Tab key reached keeps its keys as well.
- The inspector no longer stands still after a slider, such as the bend of a text, is dragged and brought back to where it was.
- When the window can't make a step that the assistant asked for, the assistant hears why at once, instead of waiting up to 15 minutes and being told that the shapes are too detailed.
- A key being typed into the settings stays when the credit of OpenRouter arrives, and the lists of the sheets for papercraft, hinges, material tests and devices keep the focus, so that the arrow keys go on through them.
- The brush of a print's mask shows its stroke as you draw it, and its crosshair goes once another object is selected.
- A note of the app, such as one about a failed build in 3D, waits until the question about unsaved changes is answered, instead of taking its place.
- What you type into the inspector stays yours while the drawing changes, as while an agent works. Half a number typed became a step of its own, Tab left the next field without its selection, so that 50 typed over a height of 30 made 5030, and the second parameter changed put its value into the first.
- A value typed for an object is of that object, also where a click on another one follows right away: the other one took it before, and a click beside every object lost it.
- The power, the speed and the other values of a layer stay yours in the same way: typing 120 mm/s while an agent drew made the layer cut at 1 mm/s, and the next keys, such as Backspace, went to the drawing. Tab goes from the power to the speed and stays there.
- A button of the inspector or of a layer pressed right after a value typed does what it says. Its click got lost where the value drew the panel anew meanwhile.
- A button, a list and a box of the inspector reached by the keyboard keep the focus after they were used.
- An address typed to pair a device stays in its field as the search ends, and so does the focus.
- The width or height typed for a turned ellipse no longer moves it to the side: its left or top edge stays, as that of one that isn't turned.
- The window says in German, too, why a stretch, a living hinge, a sticker sheet, vinyl in colours, weeding lines, words on a card or an iron-on template can't be made, and what helps there. It showed the English words meant for the agent, with the names of its tools.
- The bar above the canvas says in German, too, why no subject was cut out, no line drawing, text or 3D model came of a picture, and what you can do about it.
- Escape and Cancel in the editor of an assembly guide ask before they throw your changes away.
- The number of copies to spread along a side stays in its field for the next object. The field always showed 3, while the button made as many as were typed last.
- Screen readers name the fields of the fill, the stroke and the angle of a bent text, and the colours of a gradient are chosen with Enter and moved with the arrow keys.
- The search of commands no longer offers to cut out an object, which needs the point of a right click and did nothing from there.
- A drawing inside a crystal belongs to the X1: the title bar names it, and a click on the X1 in the list of the devices leaves the crystal as it is.
- The values of the C1 and the thickness of a material show a decimal comma in German.
- *Save as Preset…* now keeps all that the laser does on the layer: the lines per cm, the DPI, the time
  on each dot and the beam as well, not only the power, the speed and the passes. Presets for areas and
  pictures that you saved before lack those four: choose each on a layer once, set its lines or its dots
  and its beam, and save it again under the same name.
- A change in the sheet of the materials, such as another thickness, no longer deletes those values from
  the material: the lines, the dots and the beam that the chat gave its standard values stay.
- The menu of presets of a layer shows the preset whose dots, lines and beam the layer has, too: of two
  presets that differ only in them it showed the first, which you then couldn't choose, and renamed or
  deleted that one.
- A numbered list of the agent keeps its numbers where blank lines lie between the items, so that you
  can answer with the 2: it showed 1, 1, 1. A list right below its introduction, more lines and lists
  within an item, and lines of code show as such too, in the window and on the phone.
- The sheet of hinges and locks keeps the thickness, the play and the kerf that you typed when you
  choose another kind: it went back to the thickness of the drawing, so the parts didn't fit. The sheet
  of the material test keeps the size of a cell, the gap and the title, and *Test* of the push in the
  sheet of the phone keeps an address that you haven't saved yet.
- Bring forward and send backward have keys that every keyboard types: Ctrl+Page Up and Ctrl+Page Down,
  with Shift all the way to the front or the back. Ctrl+] and Ctrl+[ work as before, but a German
  keyboard can't type them; the menus and the shortcuts of F1 show the ones that yours has.
- The sheet of the shortcuts (F1) names every shortcut, also those of the tabs, the settings, *Join*,
  *Paste in Place*, the real size and the search of the chat.
- The history says every step in German in a German window: some fifty were in English or half of each,
  such as those of the O1, the crystal, the jigs, the parts in 3D and the presets.
- The sliders of a picture work again after an engraving that failed, not only after the next start.
- Removing a print of the O1 above the one that you edit no longer moves the brush and the picker to the
  mask of another print.
- The notes of an update stay where you read them while it downloads, instead of going back to the top
  each second.
- A screen reader says each message of the chat once, when it is whole, and what failed or waits for you,
  instead of every word as it streams and the time of a job each second. The dot of a tool says whether
  it is done or failed, and a failed one is a diamond, not only red.
- The menu of a layer also renames it and moves it up or down, so that both work without a mouse: open it
  with the menu key on a button of the layer, or find *Rename Layer*, *Move Layer Up* and *Move Layer
  Down* in the search (Ctrl+K).
- A German window shows the kerf, the power and the speed of a layer with a comma, and says in German
  why the numbers of a hinge or a lock make no kit.
- A message from the phone is no longer lost when Promptline can't be reached: its words, photos,
  sketches and objects come back into the field, and a line says why it wasn't sent.
- After the phone slept or lost the Wi-Fi while the agent wrote, the last answer no longer stands
  twice in its chat, the second time cut off in the middle.
- The Live tab of the phone asks a Promptline that is closed again after a second, then ever later,
  instead of hundreds of times a second, and says that Promptline can't be reached.
- The canvas of the phone goes along with your finger: it went only half as far, and stuttered, as
  the names of the plates ran ahead. Two quick moves no longer fit it.
- A double tap on the canvas of the phone fits it and nothing else: it also pointed at an object, and
  the least slip of the second tap undid it.
- The canvas of the phone stays where you moved and zoomed it while you write in the chat, instead of
  fitting itself each time you come back.
- The phone says which photos it left out, as a message takes six, or couldn't read, and keeps the
  others. A sketch no longer vanishes when six photos wait: the pad opens only where it has room.
  Send waits for photos that are still being made ready.
- What a tap on the phone couldn't do shows over the sheet that is open, where it was hidden behind
  it: *Use This One*, a guide that is gone, Pictures and PDFs without a connection, which now has a
  button to try again.
- With Promptline away, the phone says that a tap did nothing, such as **Keep**, another project or
  **Undo**, and shows what is still so.
- The phone shows the button for a photo of the bed only where an X1 is paired, and the sheet that
  saves a recipe offers the messages after it only where there are some.
- The sheets for a quote, for a crystal and for the offset between two devices have their buttons
  again, which stood there as plain words, and the steps of the offset no longer run out of the sheet.
- Errors, warnings and the processes of the layers can be read in the dark look too, where they stood
  dark red on dark grey, and the limits of your plan in the light one.
- With a light accent of the system, such as yellow or gold, the words on it are black instead of
  white on yellow, and links and rings of the focus are dark enough to see.
- On a narrow phone, or one whose display is set large, nothing runs over the edge any more: the bell,
  **Discard** and **Next** of a guide were cut off, and German words of the card of a guide broke in
  the middle. The field to write in keeps its room while the agent works.
- A swipe across the words of a guide's step goes to the next step on a phone, too.
- The phone has colours that can be read in both looks, small buttons take a finger beside them, nothing
  pulses where the phone asks for less motion, and a screen reader hears an answer once, not again
  with each word.
- After an update of Promptline, the phone no longer loads its new page while you write or sketch, and
  keeps the message that you began, with its photos.

### Performance

- Promptline no longer stands still for seconds before it shows a large kit in 3D or draws its assembly guide. It looked at the shape of the same wheel again for every point of every hole: at 150 parts it took over 4 seconds, now a tenth of a second.
- An animation of the assembly of a large kit no longer holds the window for ten seconds and more: a kit of 150 parts takes one second, and the pictures of the steps of an assembly guide take a quarter of their time.
- The paper round a design in 3D comes at once: the window stood still for 7 seconds with 20 round parts, and for 15 seconds with 100.
- The 3D view and the list of parts of a large kit come sooner after a project opens: the outlines of 500 parts are read two and a half times as fast, and moving parts keeps less of their former places in memory.
- *Assemble in 3D* takes a fifth less time for a large kit of alike parts, half the time for one whose parts all differ, and the window keeps answering while the chat puts a kit together or letters its parts: 500 parts held it for 8 and 4 seconds.
- **Large selections no longer stop the window for seconds.** *Join Paths* on the lines of a DXF, *Fill Holes*, *Offset*, *Outline stroke*, vinyl, peel tabs and borders, sticker sheets, test grids, jigs and templates to iron on take a time in the number of the shapes, not in its square: 10,000 lines join in a tenth of a second instead of 8, the peel tabs of 1,000 stickers come in a tenth instead of 2, and the holes of 3,000 letters are filled in a tenth instead of more than 1.
- **Keeping one of the variants of a large drawing** takes a moment, where it took 18 seconds for 10,000 objects in groups. Taking all of its groups apart and inserting a large template are quicker too.
- *Assemble in 3D* puts the parts together beside the window, which says above the canvas, and on the button of the 3D view, that it works. A kit of 500 parts stopped it for up to 4 seconds. Where the drawing changes meanwhile, it stays as it is, and Promptline says so.
- A large SVG or DXF comes in while the window keeps answering: reading a traced picture of 8 MB stopped it for half a second, and one that came in while the drawing changed for as long again.
- The animation of the assembly of a product picture is planned in a fraction of the time for a kit whose outlines have thousands of points.
- The weeding of a page of thousands of letters shows in about half the time.
- Changing the colour, the process, the size or the place of a whole layer in the chat takes a moment in a drawing of thousands of objects, where the app stood still for 16 seconds before; so does moving them to another layer.
- Deleting an object of a large drawing with hundreds of groups no longer holds the app for two seconds, in the window and in the chat.
- Letting findings of the check stand in the chat no longer holds the app for a second in a large drawing: the check runs beside it.
- A change of a whole layer costs less of your plan: the answer to the agent names at most 200 of its objects and how many more, where it repeated each of thousands, which stayed in the chat for every later step.
- The agent groups thousands of objects at once: 5,000 took 4.6 seconds in which Promptline stood still, and take 0.15 now.
- The window goes on answering while the agent smooths paths, cleans them up or places an SVG file: a trace of 300 parts held Promptline for more than 5 seconds, a file of 2,000 paths for 2. A change that you make meanwhile stays.
- The agent gets short answers about large selections, so that a chat uses less of your quota: everything selected in a drawing of 2,000 objects took 130 kB of its context, and 4 kB now. The parts of a large kit come back only as they are placed, not all of them each time.
- Promptline frees the memory of projects closed long ago: the agent's tools kept the last 64 drawings that they had read, with all their pictures.
- *Cut around print* and *Find free area* no longer hold the window up for a second and more on a scan of a whole mat or board, or on a photo of the X1.
- *Fetch last scan* of the O1 and the series on its board take a scan that Promptline has read before without reading and decoding it again.
- Photos and the live video of the X1 cost Promptline a tenth of the work to receive, and a camera that goes on sending after its live video was closed costs none.
- *Print onto cut parts* tells the parts on the board by their outline some 6 times faster, and copies of one part a hundred times faster, so that the window no longer stands still for seconds. An offcut on the board no longer costs seconds and gigabytes where many parts of the design are missing.
- Promptline finds the material on a photo of the X1's bed four times faster where much is printed on it, and *Cut around print* on it takes a third of the time. The assistant's search for the material on the photo under the drawing no longer holds the window up.
- The search for blanks on a scan of the O1's board takes a third of the time where many of them lie on it.
- Pictures in PNG open in about half the time, such as for a change of one spot or a clear background.
- **Duplicate, paste and repeat of a large selection take a moment, not minutes.** 3,000 objects took 5 seconds and 200 groups 13, with the window frozen. The same goes for the copy of a layer, for the pen and the shape tools in a drawing with thousands of paths called *Path 1*, *Path 2* and so on, and for designs laid onto many blanks or into a jig.
- **Break Apart and a right click on a traced picture are quick again.** A picture of 5,000 parts took 10 seconds to break apart, and a second for each right click.
- **The check of a sheet with thousands of groups**, such as a sticker each, takes a fraction of a second, where it took four.
- **Ungrouping a large drawing** of 500 groups takes a tenth of a second instead of three.
- **Engraving a large photo is two to six times as fast**, cutting it to a part and clearing its background five times. A photo of 12 million pixels took three to seven seconds for its dots, now about one.
- **Promptline no longer takes more and more memory** while large paths are scaled or changed. 200 paths of 2,000 points took 70 MB more with every step and never gave them back; what is kept now has a limit.
- The check of a drawing with long lines aslant, such as slats turned across the bed, takes under a second where it took up to 16, and a plan of many metres, as a DXF brings it, is checked too, where the check failed.
- A living hinge of thousands of slits, or a hatch of a DXF, no longer freezes the window for seconds at each change while it is selected, and thousands of lines join at once.
- The preview of an iron-on template with printed pieces, such as a set of round badges, shows in about a second where it took five.
- The preview of an inlay of hundreds of shapes shows many times faster, half a second for 500 shapes with their numbers.
- Finding a free place on material that the camera found, such as slices of a branch, takes a moment where it took seconds.
- Each step of a drawing with many objects that follow a side or keep a centre leaves them alone where their side stays, instead of moving each four times to where it is.
- Undoing a long move with the arrow keys of a thousand objects is immediate, where it took seconds.
- A page of text breaks into two or three lines that fit a shape at once, where it took seconds.
- Selecting two large groups, such as two imported drawings, no longer freezes the window for seconds to minutes, nor does each move of them.
- *Clean Up Paths* takes a third to a tenth of the time on drawings of many shapes that stand apart.
- A step that adds many layers or groups with their objects, such as a material test or a template, takes a twentieth of the time in a drawing of thousands of objects, and so does taking it back.
- Changing the mask of a print pass, dragging its picture and showing the prints on the material take a fraction of the time, as do the masks of a picture at its full size when it is sent to xTool Studio.
- A plate of two sides with many cuts no longer slows every step down: with 2,000 parts, the job of its back took more than a second after each step. Panning, zooming and dragging stay smooth too, as the front turned over is drawn from what was worked out before.
- Peel tabs for a sheet of stickers come at once: 50 stickers froze the window for more than two seconds, 200 for 40.
- A black and white scan in a PDF comes in without holding the app for seconds, and nesting many round parts with *Turn parts* starts sooner.
- **A traced SVG comes in at once.** A drawing of 2,000 shapes in one path, filled by the rule of even and odd as Inkscape and Illustrator write it, held the window up for 9 seconds, one of 5,000 for 40. It now takes less than one.
- **Middle lines of a dark picture take a moment.** *Vectorize* with middle lines took over a minute for a picture with a large dark area; it now takes about a second.
- **Projects of xTool Creative Space with large pictures open faster**, a picture of 20 MB in a tenth of a second rather than three, and a path of ten thousand points stretches at once.
- The check of a design with thousands of findings, such as parts laid too close to each other, no longer takes seconds: 5,000 such parts take 0.2 instead of 3 seconds.
- The 3D pictures of an assembly guide take 2 to 3 seconds, however busy the window is. While an answer streamed or a live video ran, the pictures of 38 steps took up to 45 seconds. Product pictures, sketches, marked regions and pasted WebP pictures no longer wait either.
- Promptline opens its window about a tenth of a second sooner: the tools of the crystals load only once they are needed.
- The check in the window is ready soon after many quick steps in a large drawing, such as those of the agent. It checks the newest drawing next, not every one on the way: after 20 steps in a drawing of 10,000 objects 5 instead of 49 seconds later.
- The window answers while the agent counts how many more of a part fit. The count takes a few seconds in a large drawing, during which the window stood still, up to 18 seconds in a drawing of 2,000 objects.
- Measuring or scaling many objects costs the agent less of your quota: `measure` and `transform_objects` answer with the boxes of the first 100 and how many more there are. For 5,000 objects that was more than 350 kB of text each time.
- The window no longer stands still while a file for the laser makes up for the kerf, for which a detailed design took seconds, nor while letters get the bridges of a stencil or are joined: a stencil of 60 letters took five seconds in the window. Workers do it beside it, and a stencil takes a sixth of the time.
- Snapping to the points of other objects keeps up with the pointer in a drawing of 10,000 objects. With many detailed paths, each move of the pointer took a tenth of a second, and the first after each change over a second.
- *Change only this* takes a few megabytes for its steps to undo, where a large photo took over a gigabyte, and undo goes back to the first mark.
- The first check of small, fine paths, such as traced ornaments of a few mm with thousands of points,
  takes well under a second for fifty of them, where it took up to 40 seconds.
- **Before**, under an answer of the agent, shows the drawing before it without sending all pictures of the project again: 78 MB in a large one.
- Files of many shapes come in at once: an SVG of 10,000 paths, which held all windows for more than four seconds, and a PDF of 20,000, which held them for a quarter of a minute.
- The windows go on answering while a scanned PDF of many pages or a large project of xTool Studio comes in, which held them for seconds, and while a picture is aligned to its print, for a second or more.
- New pictures with a clear background, and a spot of a picture that changes alone, no longer hold the windows for half a second to a second each.
- Papercraft of a large file of a model keeps the windows free from its first moment, and a model of many pieces shows them coming for three seconds at most.
- After a turn round the 3D model, Promptline finds the model in the pictures of SolidCraft's window two to three times as fast, and the window answers meanwhile. Before, it stood still for up to some seconds with a large screen.
- A large file that you give the agent while it works no longer slows the window: Claude Code says each message again, and Promptline reads one of 20 MB in 0.03 s instead of over a second.
- While a phone is connected, Promptline no longer reads all your templates every three seconds: with 30 templates that hold pictures, the window stood still for half a second each time.
- A phone in your pocket no longer slows the window: while its page is not in front, Promptline leaves out the drawing, which took up to 0.1 s after each step of a large one, and brings it as you go back to the page. What waits for a phone that sleeps no longer fills the memory of the computer.
- On a computer without a graphics card, such as a virtual machine, a traced photo shows in less than half a second. Whether it did was up to chance at each start of Promptline: otherwise the window stood still for one to four seconds with each such step.
- *Smooth Paths* takes a tenth of the time, and works off the window for many or long paths, which says above the canvas that it does. A thousand small shapes of a traced picture stopped the window for 14 seconds.
- Pasting, grouping and pointing the chat to thousands of objects no longer stops the window. Shapes pasted from another program came in 11 seconds for 4,000 and come in a tenth of a second, a group of 4,000 took 3 seconds, and *Add to Chat as Reference* on a group of 2,000 took 5 seconds.
- The Tab key goes from object to object at once in a drawing of 10,000 objects, where each press took over 2 seconds.
- *Save the Material Preview* draws its picture off the window, which stood still for a second or two.
- The history of a drawing of thousands of steps shows the 200 around the current one, and the others with a click, as each step wrote all of them anew.
- An order of 500 copies is laid out in about a second, where its sheet froze for half a minute after each key, and a series of many names is made as quickly.
- The sheets that weed vinyl and cut a design in vinyl take a fraction of the time with thousands of shapes, and weed drawings with any number of points.
- The preview of a sheet that takes long, such as an order of hundreds or the weeding of thousands of shapes, waits until you pause typing, and its button takes what the preview made.
- The pen and the shape tools keep up with the pointer in drawings of thousands of objects, such as imported ones whose paths are named Path 1, Path 2 and so on.
- The command search answers each key at once with a traced picture or thousands of objects selected.
- The list of the fonts takes little memory however far you scroll, where it kept every font it showed, and large fonts, such as those of Chinese and Japanese, show and open several times faster.
- Pictures that the model made sharp give their memory back after a few minutes, which was hundreds of megabytes until the app closed.
- The inspector no longer waits for half a second at each change where thousands of objects are selected and thousands lie on a hidden layer.
- The layers panel stays quick with thousands of objects in one open group, as projects of xTool Studio
  bring them: a step took 1 s with 3,000 of them and almost 3 s with 10,000, and takes 0.03 s now.
- The canvas of the phone zooms smoothly under two fingers in a large drawing, four times as fast as
  before with 5,000 objects, and shows again at once after another tab.
- The page of the phone is a third as large, and so opens sooner: it brings only the texts that
  it shows. The worker that makes the parts of the 3D view is a sixteenth of its size.
- Promptline takes some 110 MB less on your disk, and its installer is smaller: the packages that are
  built into the app no longer lie beside it a second time, and of Chromium's own languages it brings
  English and German alone.

### Security

- A project from someone else can no longer name a file of your computer, such as a key, for the agent, the chat or a phone to read: of the files that its chat names, Promptline reads only those that it keeps for the chat itself.

## [1.47.0](https://github.com/Dennis-Otto/promptline/compare/v1.46.0...v1.47.0) (2026-12-21)

### Features

- The cover of an assembly guide shows the finished piece in 3D once its parts are placed, instead of
  the plates with their holders and test cuts. A picture that you choose still comes first.
- The assembly guide thinks along: before it draws, it checks every step against the 3D model. It
  refuses a guide in which a part goes on twice, is never put on, shows before its step, lies inside
  another part or floats, and names each such mistake with its letter.
- Each step of a guide counts the parts that it puts on, such as *24×* of the 96 profiles of the tyres,
  names the plate that they are cut from, and shows the parts that lie there from before faint.
- A step whose parts hold only once a later part is on says on its own what to hold until then, such
  as *The 4 parts J hold only once part K is on: hold them until then.*, in the PDF and on the phone.
- A new page of the guide shows the plates as the laser cuts them, each part with its letter on it, so
  that you find each part on the plates.
- Two steps share a page of the PDF wherever they fit, each with *Step 3 of 38* above it.

### Bug fixes

- The pictures of an assembly guide show engravings dark, burnt into the wood, never in the colours of their layers.
- Each new part of a step comes out of its place the way that it goes in: a wheel along its axle, a clip from above along the opening of its slot, a windscreen off its face. Parts show see-through only where they really hide the new ones.
- A step that would lift a part out through parts placed before it, with its arrows through their wood, is refused with the order that puts the part in first, such as a windscreen before the bonnet. `place_parts` takes such an order without placing the parts again.
- `place_parts` and the check of a build find a finger or a stem inside another part also away from the edges of its box, as the stems of the mirrors of a windscreen placed too high, and `place_parts` says so at once, without a build.
- The list of the parts of a guide shows one of several copies of a part at its own size with how many there are, and each part with its holes, so that wheels with different bores no longer look alike.

## [1.46.0](https://github.com/Dennis-Otto/promptline/compare/v1.45.0...v1.46.0) (2026-12-21)

### Features

- The chat makes pictures through OpenRouter too, with Nano Banana 3, Nano Banana Pro or GPT Image 2.6 and the credit of your OpenRouter account. **Sign in with OpenRouter** in the settings under **Pictures** signs you in in the browser, without a key to copy; the settings then show what credit is left, with **Add credit**, and the chat says it after each job.
- Promptline reads the text of a picture here on the computer, such as of a photo of a sign or a scanned label: *Recognize Text* in the context menu of a picture writes each line in its place as a text to engrave, its letters as large as the line, and *lies den Text* in the chat shows the text read, without the agent and its quota. Tesseract reads German and English in a few seconds; its language data download once, 4 MB, at the first text read.

## [1.45.0](https://github.com/Dennis-Otto/promptline/compare/v1.44.0...v1.45.0) (2026-12-21)

### Features

- The chat makes pictures with Nano Banana 3 or Nano Banana Pro of Google too, with a key of your own from Google AI Studio. **Get a key** in the settings under **Pictures** opens the page where you make one, and Promptline checks a key with its provider as you save it.
- Pictures of your own keys show what they cost: the list of picture models names the price of a picture, the row of a job what it will cost, and once it is done, the chat says what it cost and what this month cost so far; the inspector names what each picture cost. A budget of pictures a month under **Pictures** stops new jobs once it is reached.

### Bug fixes

- Pictures with your own OpenAI key work again: OpenAI shut down gpt-image-1 on 23 October 2026, and Promptline asks for gpt-image-2.6-sunburst, which OpenAI names in its place.

## [1.44.0](https://github.com/Dennis-Otto/promptline/compare/v1.43.0...v1.44.0) (2026-12-21)

### Features

- A short, clear request in the chat about one picture, such as "stell das frei", "remove the background", "als Strichzeichnung", "make a depth map", "vektorisieren", or "mach daraus ein 3D-Modell" in a crystal, now runs at once on your computer, with the same tool that the agent would call, without the agent and its quota. Anything longer or unclear goes to Claude Code or Codex as before, as does a request that fails here, and the agent reads at your next message what ran in between.
- Right-click a selected picture and choose *Cut Out the Object Here* to keep only the object under the pointer, such as one cup on a table or one person of a group, with the rest made clear. SAM does it on your computer, in a few seconds, without the picture model or an upload; it downloads once, 40 MB. In the chat, `cut_out_object` does the same at a point in mm, for the whole object, a part of it or a detail.
- What one local model made, the next takes as it is: a picture that SAM or ISNet cut out keeps its clear background, so *Remove Background* changes nothing, the silhouette of *Vectorize* comes from its own pixels, and the 3D model, the line drawing, the sticker and the papercraft start from it without cutting it out again.
- Promptline draws a photo as clean black lines here on the computer, in seconds, with Informative Drawings: ask the chat for a line drawing (`draw_as_lines`), for example to engrave a photo as a drawing or to make a colouring page. Its model downloads once, 17 MB, at the first line drawing.
- *Vectorize* with *As a line drawing* makes the line drawing itself and traces it in the same step, without ChatGPT and without the picture model's quota; only where the model can't come does the chat's picture model draw it.
- Papercraft of a photo: ask the chat to unfold a picture of the drawing (`unfold_model` with `picture`), and TripoSR makes a model of 3D of its subject here on the computer first, its background cut away by ISNet, then Promptline unfolds it for the C1, the X1 or the O1. A picture that holds a model already, as `add_3d_model` made, is unfolded as it is.
- Papercraft reads models of PLY, 3MF, AMF and GLB as well as STL and OBJ, in the chat and in the sheet of the window.

### Bug fixes

- *Show the Crystal in 3D* on a computer without WebGL, such as a virtual machine without a graphics card, no longer shows only an error: the sheet says that the 3D view cannot start there, and still shows the size of the block and of the engraving, its points and warnings, and *Export for xTool Studio…*.
- **Ids such as `constructor`:** an object or a group whose id is also a name of every JavaScript object, such as `constructor`, `toString` or `__proto__`, can now be added, and a step that names one that isn't there is refused instead of acting on something that isn't part of the drawing. The DXF export keeps an object of the id `__proto__`, and a model to unfold is refused when a face names a point it doesn't have.

## [1.43.0](https://github.com/Dennis-Otto/promptline/compare/v1.42.0...v1.43.0) (2026-12-20)

### Features

- *Remove Background* and `remove_background` free the subject of any photo here on the computer, in seconds, with ISNet: a person before a wall, a product with its shadow on a table. Only a plain background is still cleared by its colour. Nothing goes to ChatGPT, and the picture model's quota stays untouched.
- A sticker of a photo (`sticker_from_picture`) cuts its subject out with ISNet the same way, in seconds instead of a minute or two; only a cartoon is still drawn by ChatGPT.
- *Vectorize* makes a silhouette of a photo itself, with ISNet, and traces it in the same step; only a line drawing still comes from the picture model.
- The chat agent takes what runs here on the computer first, and the picture model or an online service only where you ask for it, where the result should look different from the picture, or where the local way failed.

### Security

- **Updates and installers:** the app's updater and the tools that build the installers now compare versions with semver 7.8.6 instead of 7.7.4, which a crafted version range could stall for a long time (CVE-2026-137201).

## [1.42.0](https://github.com/Dennis-Otto/promptline/compare/v1.41.0...v1.42.0) (2026-12-20)

### Features

- **Engrave inside K9 crystal with the X1.** The new machine *xTool X1 · inside crystal* makes the artboard the front of your block of crystal, in the size you give or as one of the blocks that are sold, and turns anything on it into the cloud of points that xTool Studio's *Inner engraving* burns into the glass: photos, texts, SVGs and shapes flat, extruded, as a 2.5D relief or as a closed body, each at the depth, thickness and density you set in the inspector or ask for in the chat. Real models of 3D go in too: drop an STL, OBJ, PLY, 3MF, AMF or GLB into the chat, or describe a model and the chat builds it closed on every side. *Show in 3D* shows the points in the glass with its size in mm, follows every change and turns freely with the mouse, and *Export for xTool Studio* writes the PLY for *Inner engraving*, or a closed mesh in any format that xTool Studio takes.
- **Turn a photo into a real model in 3D for the crystal.** *Make a 3D model* in the inspector of a picture in the crystal, or the chat, makes a closed model of the picture's subject with every side and the back, and puts it in the picture's place at its size and depth, ready to engrave inside the glass. TripoSR makes it here on your computer, in seconds on the graphics card, after a download of 485 MB at the first model; a description or an idea becomes a model the same way, by a picture that the chat draws first. With a key of fal.ai in the settings, the chat makes a finer model online where you ask for it, for about $0.02 a model.
- **Join models and shapes into one body in the crystal.** The chat joins a model of the crystal, such as one that TripoSR made of a photo or one from a file, with shapes that it builds and with other models: a figure on a round base with a soft seam, inside a heart, or with a name cut out of it. The joined body is closed and engraves without the surfaces inside where its parts overlap, which two models side by side would show as points in the glass. It lies where the model lay, at its size, and takes its place unless you ask the chat to keep the models.
- A photo becomes a 3D model for the crystal even where its subject stands on a busy background, such as a figure on a chair: Promptline cuts the subject out first, here on the computer, with ISNet, which it downloads once (179 MB) with the first such photo. The photo no longer goes to ChatGPT first for a version on white.

### Bug fixes

- **The chat with Claude Code has all of its tools again.** Since 1.34.4, Claude Code left eight tools of Promptline out of the chat because of the form of their input, so that the chat couldn't put a 3D model into a crystal or turn it, place the parts of a model in 3D or set their joints, measure the height with the red dot, constrain a side of a path, or set where the material lies and where a print pass prints, and told you it had no tool for it. The chat has every tool again.
- **A 3D model goes onto a layer that engraves.** A model that the chat or the button *Make a 3D model* put into a crystal went onto the first layer that the laser makes, also one that cuts, such as *Schnitt* in a drawing that was for the X1 before, and the check then found that the crystal can't cut it. It now goes onto the first layer that engraves, or onto a layer of its own.

## [1.41.0](https://github.com/Dennis-Otto/promptline/compare/v1.40.0...v1.41.0) (2026-12-20)

### Features

- **Finer zoom, and a zoom field in the status bar.** A notch of the mouse wheel with Ctrl now zooms 10 % about the pointer instead of about 40 %, whatever display scaling Windows uses, and a pinch of the trackpad stays as smooth as before. The zoom buttons and Ctrl with + or − step through the levels 10, 25, 50, 75, 100, 150, 200, 300, 400 and 800 %. The zoom percent in the status bar is now a field: type a number, with a comma or a point, and press Enter, or open its list for fitting the artboard, fitting the selection and the levels; letters are left out, Escape puts the zoom back, and the arrow keys step a level. The chat's agent can set the same percent. Many turns of the wheel within one frame now draw the canvas once, so zooming large projects stays smooth.

### Bug fixes

- Product videos (WebM and MP4) no longer fail with "the window recorded no frames" while nobody is at the computer, such as when the chat makes one at night. Promptline now encodes each frame as soon as it is drawn, so a video is ready in a fraction of its length and plays evenly.

### Performance

- **Each step of a large design shows two to four times sooner.** In a design of 10,000 parts, a part moved, added or taken away shows in 49 ms instead of 182 to 199 ms while the chat shows, and in 115 to 132 ms instead of 232 to 282 ms with the inspector open. The plates, the steps of the devices and the price keep what a step leaves as it was, and the inspector, while the chat hides it, waits with the time of the job and the order of the cuts too. Every number is the same as before.
- **The first question about a plate after opening a large project doesn't hold Promptline up.** The boxes of all parts are worked out in the background after opening, so the first open in xTool Studio holds Promptline for 50 ms instead of 306 ms, and the first picture put on a part for 126 ms instead of 325 ms.
- **Path data reads three times faster** for the boxes, the lengths of the cuts and the check, to the same numbers as before.
- **Promptline opens its window sooner.** The app now reads its MCP server, with the tools of the chat and their schemas, only once its window is opening, and the link to SolidCraft only when it first talks to SolidCraft: before the window the main process has 3.4 instead of 6 MB of code to read. On a cold start the window opens about 0.07 seconds sooner and the canvas is ready about 0.2 seconds sooner, and the chat's agent finds the MCP server as early as before.

## [1.40.0](https://github.com/Dennis-Otto/promptline/compare/v1.39.0...v1.40.0) (2026-12-20)

### Features

- **Product pictures before you cut.** Ask the chat for pictures of your piece for your shop or Instagram, or press **Product picture …** under the 3D view: Promptline draws the piece in the colour and grain of its wood, the engravings burnt in and printed pictures in their colours, in soft studio light with gentle shadows, on white, light grey or a clear background, square or in the shapes of a post, a landscape picture or a story, up to 3000 pixels. It also turns the piece once round or brings its parts together one after another, as a GIF or a video. The chat keeps each file ready to download.

### Bug fixes

- **Print on a board is no longer taken for a holder.** On the photo of a board printed all over, such as by the O1, the parts of the print, a stripe, a pale part of a model plane or the corner of a frame, were found as dozens of clamps, and their areas kept free stopped the plate from opening in xTool Studio. Now a holder at the edge of the material has to reach over it onto the bed, and one on the material has the shape of a magnet; print within the outline of the board belongs to the board.
- **A scan of the O1 that can't start says why.** Where the O1 couldn't go home, the first move of its scan, Promptline said only *couldn't finish /v1/project/control/home: 1*. Now the sheet and the chat say that nothing was scanned, what to check before starting again, and that *Fetch last scan* takes a scan made in xTool Studio instead.
- A photo of the bed of the X1 no longer takes the honeycomb in shadow, at the far edges of the bed, for dark pieces of material. Black acrylic, black slate and dark wood are still found.

### Performance

- **Large designs in 3D and in SolidCraft keep up with every edit.** A build in SolidCraft again after an edit checks only the parts that changed and those round them, and knows a picture by a short fingerprint instead of reading all its bytes: with 500 assembled parts and 45 pictures it is ready in 50 instead of 170 milliseconds, and a flat design of 10,000 parts in a quarter of a second instead of one and a half to two and a half seconds. The 3D view of such a design gets only the parts that changed after an edit, a kilobyte instead of eight megabytes, and works out how the parts come apart only once you move the slider: it opens without the second that it stood still for that. Every part, every finding of the check and every rebuilt part stays exactly as before.

## [1.39.0](https://github.com/Dennis-Otto/promptline/compare/v1.38.0...v1.39.0) (2026-12-20)

### Features

- **A task that a limit of your plan stops goes on, by itself or with the other agent.** Once less than a tenth of the 5-hour or the weekly limit is left, a quiet note in the chat says so, and the agent keeps a checkpoint and notes what is done and what is still left, which the chat shows as *Still to do*. Where the limit stops it, a row under the task says when the limit starts anew and counts down to it: then the chat goes on with the task by itself, in the same session, unless you click **Don't go on by itself** or turn **Go on after a limit** off in the settings. Where the other agent is set up and has quota left, **Continue with Codex** or **Continue with Claude Code** goes on at once, and the other agent gets a short handover of your messages, the last answers, the steps made, what is still left and the drawing as it is. **Switch agents at a limit** in the settings does that by itself.

### Performance

- **A photo traced into a large design shows at once.** The canvas reads path data five times faster, and reads each path once for its box and its drawing. For a photo traced in six colours, 1.7 MB of path data in a design of 10,000 parts, the window was busy for a second; now for 0.3 s, and the traced drawing shows before the agent gets its answer. The drawing is the same, pixel for pixel.
- **The price of the job waits while the chat hides the inspector.** It is worked out when the inspector shows, not at every step of the agent. For the traced photo, that took 0.2 to 0.3 s.
- **Each step of a large design looks for variants once.** The canvas, the plates and the step bar asked for them four to five times, 15 to 20 ms of each step at 10,000 parts.
- **The 3D view opens large models in a blink and stays smooth while they change.** The view makes the shape of each part beside the page, in a worker of its own, and shows each part as it comes, so that the window answers all the while; the copies of a part, such as the same wheel eight times over, share one shape, a part that only moved keeps its shape, and a change makes again only the parts that it changed. The shapes are made seven times as fast, and the model comes from the app packed, in a fraction of the time. A design of 156 wheels of 2,100 points each opens in 0.2 instead of 4.2 seconds, during which the window stood still for 3.9 seconds, and follows a change of one wheel in 0.3 instead of 1.1 seconds; another thickness for all takes 0.3 instead of 4.2 seconds. Eight copies of it, 1,248 wheels, open in half a second instead of eight and a half minutes, during which the window stood still, and follow a change of one wheel in under a second instead of seven minutes. Every part looks exactly as before.

## [1.38.0](https://github.com/Dennis-Otto/promptline/compare/v1.37.1...v1.38.0) (2026-12-20)

### Features

- A part can lie at an angle in 3D: `place_parts` tilts it about a line through its corner or through a point of the edge that it leans on, such as a windscreen leaning on its pillars, a sloping roof or a tread in a slot of a wheel. The 3D view, the build in SolidCraft and the check follow the tilt, and a picture on a tilted face reads as on its plate.
- **Projects of Atomm in the chat.** Paste the link of a project of Atomm, xTool's community,
  and the agent reads it: what it is, its machine, its material, the power and speed of each
  step, the newest comments and its license, and looks at its pictures. Ask for it, and the
  agent imports its file of xTool Studio onto the canvas, downloaded with your own sign-in at
  Atomm, which you make in a window of Atomm itself; Promptline never sees your password.
- **Test the fit before the big cut, and the whole design fits.** A click on the slot of a
  kerf test that fits now asks whether to bring the design to that kerf, and lists each
  change, such as *Box 1 0.1 mm → 0.2 mm*: every box with finger joints and every hinge,
  latch or lock that makes up for a kerf of its own is drawn again with it, each part where
  nesting put it, together with the layers to cut and a parameter named `kerf`, as one
  step that undo takes back. The press fits of pins and axles follow on their own. *Apply to
  the design* in the inspector of the test, or *Apply the Material's Kerf to the Design* in
  the search of the commands, does it later; a box or kit changed by hand stays as it is.
- **The agent offers a kerf test before the first big cut.** Where the kerf of the material
  is still an estimate and a box, a kit or a press fit depends on it, the agent offers a kerf
  test to cut first, and brings the design to the kerf that fits with the new tool
  `apply_kerf`; where you don't want one, it goes on.
- **A quote for each job.** *Quote…* reckons what a design costs to make and what to charge for it, for one piece and for the count you type: each plate with its material and the time and cost of each machine, the assembly from the time of the newest assembly guide or as you type it, the extra work once per order, and the markup, net price, VAT and total, saved as a PDF on A4. Your machine and labour rates, extra minutes, markup, VAT and currency go under *Quote* in the settings, and each material of the library can have a price per sheet, per m² or per piece. Where a figure is missing, the quote says which instead of making one up. Ask the chat what a design costs or what you should charge, and it answers with the same quote.

### Bug fixes

- *Assemble in 3D* puts kits drawn in another app together by their slots: crossed slots at any angle, as the treads round a wheel, fingers in the gaps of an edge, and slots with the ribs of a press fit or a little off square. A model car of 158 parts now goes together in seconds, its four wheels with all their treads, where most of its parts stayed loose and some went on wrongly; a part whose slots stay empty comes off again instead of lying wrong.
- **A project of xTool Studio of several canvases comes in whole.** Opening or importing a
  project `.xs`, or an older one of xTool Creative Space `.xcs`, or sending it in the chat,
  brought only the canvas that was open in xTool Studio. Now each canvas comes onto a plate of
  its own, in the order of the tabs and with the canvas's name, such as *Plate 2 · Lid*;
  a canvas on the other board of the O1 comes onto a plate of that machine, and an empty canvas
  takes no plate. Imported into a drawing, the further canvases come onto new plates after the
  last.
- **Hinges, latches and locks with a kerf of their own fit after the export.** The SVG and
  DXF of a layer with a kerf no longer make up for the kerf of their parts a second time, as
  they already left out the panels of a box.

### Performance

- **Adding or removing a part of a large design sends the window a few bytes.** Each such step sent the window the ids of every object on every layer again, 110 KB for a design of 10,000 parts; now it sends only what changed in the layers, less than a kilobyte. The window shows the very same design.
- **The agent reads a large drawing and its print passes again sooner.** The boxes of the objects and the share each print pass covers are kept while the object or the picture stays the same, so a second `get_document` or `list_print_passes` doesn't work them all out again.
- **Tracing a photo in colours no longer holds up Promptline.** The check for the steps of the pixels in the traced drawings runs beside the app instead of in it, which held everything up for half a second with a large photo. The drawings and the warning are exactly as before.
- **The check of a large drawing and of each turn of the agent is much quicker.** The check
  keeps what it worked out for each object and each part and finds it again for those that
  stayed as they were, and its searches for lines that meet, double or run too close go
  faster. In a large project, the list of the check comes in about 0.15 s instead of about
  1.7 s after a change elsewhere, and the problems that the agent hears of after its turn in
  about 0.5 s instead of about 3 s. It finds exactly the same as before.

## [1.37.1](https://github.com/Dennis-Otto/promptline/compare/v1.37.0...v1.37.1) (2026-12-20)

### Performance

- **Adding and removing parts in a large drawing is quicker.** In a drawing of 10,000 paths and 45 pictures, a part that you or an agent adds or removes shows after about 0.2 to 0.3 seconds instead of 0.3 to 0.5, and the window's longest pause during it drops from about 0.28 to 0.18 seconds: the canvas now draws anew only where the part comes or goes, as it already did for a move, instead of drawing the whole drawing again. In a drawing of 2,000 paths it shows after about 0.06 seconds instead of 0.1, without a pause. Everything looks as it did.

## [1.37.0](https://github.com/Dennis-Otto/promptline/compare/v1.36.0...v1.37.0) (2026-12-20)

### Features

- **The check finds engravings that the assembled piece hides or shows the wrong way.** Once the parts are placed in 3D, Promptline looks at every engraving, score and picture on its own model of the piece, without SolidCraft: one that another part covers, with how much and which part; one on the side of a part that faces into the piece while its other side shows; a text on a wall that stands on its head or lies on its side; and a text on a floor or a seat that reads from a side the other parts hide, or across the texts of the other lying faces. Each finding names the mark, its part and what to do, such as how far to turn it. The agent hears of them as soon as it places or assembles the parts, and after its turn, so that you no longer have to find them yourself. Marks to build by, such as glue lines and part numbers, and the digits of Promptline's own locks are left out.
- **Assembly guides with their 3D pictures in one go.** The chat now makes a guide and the 3D pictures of all its steps in a single step: each step names the parts that it adds, and Promptline draws the pictures itself as it makes the PDF, the parts so far with the new ones in blue and arrows to where they go. A step can still show a photo or a generated picture beside its 3D picture, and asking for a new picture of one step, such as *show step 2 from above*, draws only that one again. Guides come faster and take much less of your quota.
- **Each part carries the letter of the assembly guide, where it won't show.** Ask the chat to letter the parts, and it scores A, B, C and so on onto each part that it placed in 3D, small, in a single-line font, on a layer of its own at low power: on a face that looks into the finished piece or lies under another part, clear of holes, slots, fingers and other engravings. Copies of one part share a letter, and the assembly guide takes the same letters, so that a kit of a hundred parts goes together by its guide, and says in its list of parts that the letters are scored on them. Where a part has no hidden face, its letter goes small to the corner where it shows least, and the chat tells you, and what engraving it on the back would take. The letters come off again as one step that undo takes back, and the check of the engravings leaves them alone.

### Bug fixes

- **Mirrored pictures land in xTool Studio where Promptline shows them.** A picture flipped for the back of a plate that is turned over, or turned and flipped, opened in xTool Studio upside down and above its place, so that parts of a design seemed to be missing or to stand apart. Promptline now writes such a picture the way xTool Studio keeps a flipped one itself.
- **Export takes the plate that you see.** With several plates, File > Export and a file that the chat makes for you to download, such as a PNG, gave the first plate whichever plate the window showed. They now take the plate on the screen, alone, as Open in xTool Studio does; a selection or the objects that the chat names are exported as before.

### Performance

- **The agent uses far less of your quota on a large drawing.** It read the whole drawing again
  and again, a dozen times and more in one answer, and in one project that took all of the
  hours of its model. Now each answer of `get_document`, `list_parts` and `read_bed` carries
  the version of the drawing, and the agent reads again only what changed since, by it or by
  you in the window, as its instructions tell it. With the calls of two real chats, the answers
  of the tools that read took about two thirds fewer tokens: 1.15 and 1.01 million before, 0.38
  and 0.33 million now.
- **Shorter answers of the tools besides.** The list of the parts names a plate once and leaves
  out what a part doesn't have, the zone on the bed comes straight within half a millimetre
  instead of in the steps of the pixels of its photo (half the size), the check lists the first
  30 objects of a finding and counts the rest, and switching a plate answers in a line rather
  than with the ids of all its objects.
- **A picture goes onto a part without holding up the app.** Putting a picture on a part from the chat, or making a picture for a part, looked at every part of the whole design first, which held up Promptline for seconds in a large design or one with many traced outlines. It now looks at the part and the outlines round it alone. The picture lies, fits and is cut exactly as before.

## [1.36.0](https://github.com/Dennis-Otto/promptline/compare/v1.35.0...v1.36.0) (2026-12-19)

### Features

- **Pictures for assembly guides in a blink, with shadows.** The chat draws the 3D pictures of every step of a guide in Promptline itself, without SolidCraft, in well under a second: lit from above with soft shadows, so that boxes, slots and fingers show their depth instead of looking flat, with the edges drawn and the engravings on their faces. The new parts of each step show in a muted blue, lifted out of their place with slim arrows to where they go, in the sober style of a technical manual, and the camera comes close to them. Before, the chat drew such pictures with shapes of its own, which took it hundreds of steps and a good part of your quota for each guide.

### Performance

- **Drags, nudges, tabs, select all and new pictures of a large drawing are quicker.** In a drawing of 10,000 paths and 45 pictures, a drag of a group of parts takes about 0.4 seconds instead of 0.7, its slowest frames 70 ms instead of 150 to 200, and a nudge shows in 0.16 seconds instead of 0.22: the first frame of a drag lifts the moved parts off the picture of the drawing instead of drawing all others again, and after each step the inspector no longer looks through the whole drawing for a cake topper, dimension lines or helpers that aren't there. Select all shows in 0.12 seconds instead of 0.25, as outlines that are closed throughout aren't read to tell whether they could be joined. The first switch back to a tab after a project opened in another shows at once, in 0.07 to 0.1 seconds instead of 0.27, as the parts of the opening project no longer push out the picture of the tab before. A new picture, as an agent's comes, shows without the whole drawing drawn again: its step and, once it is decoded, its sharp picture draw anew only where it lies, so that the window is busy for 0.5 seconds instead of 1. The count of how many more of a part fit begins once the steps rest, the bar of the steps of several devices is written anew only where it changed, and the layers panel measures the parts of a long list before it puts far ones away.
- **Working on the canvas of a large drawing is quick.** In a drawing of 10,000 paths and 45 pictures, a move of a part showed after 4.5 seconds and now after about half a second: a step such as a move, a nudge or an agent's draws anew only where the objects were and are, and a view that shows part of the drawing, as one plate of many, draws only what it shows. Selecting everything took 5 seconds and takes 0.7, the layers panel opens in a fraction of a second instead of 9 (it lists the rows near where you look), dragging everything takes 4 seconds instead of 24, and moving the pointer over a large selection, snapping while you drag and switching plates and tabs no longer work everything out again. Everything looks as it did.

## [1.35.0](https://github.com/Dennis-Otto/promptline/compare/v1.34.5...v1.35.0) (2026-12-19)

### Features

- **The chat says what each task cost, and what is left of your plan.** Under the last answer of a task, a quiet line says how long it took, from your message to the end, how many tokens it took and how many of them came from the cache, and how much of the 5-hour and the weekly limit of your Claude or ChatGPT plan it used, or the estimate of Claude Code in dollars where your plan has no such limits. Under the field, a line shows what is left of the 5-hour and the weekly limit of the agent that you chose and when each starts anew, kept current after every task, in orange once less than a tenth is left. For Codex, Promptline reads it from the files that Codex keeps of its sessions as soon as the chat opens; for Claude Code, it asks Claude Code before and after each task. The line under the answer stays in the chat of the project and shows on the phone too.
- The chat shows how far a build in SolidCraft has come: how many parts it built of how many, which last, and then that it checks the model, moves the joints or takes the picture.

### Bug fixes

- **A command right after a step of the chat acts on that step.** Where the window showed a step of the agent only with its next frame, as it does in a large drawing or in a window behind others, Select All, Delete, a shortcut, a click or the chat's own selection acted on the drawing before the step: Select All chose the objects that the step had just removed, and nothing stayed selected. The window now shows the newest step first. Keys that only type into a field still leave it to its frame, so the chat field stays as fast as before.
- A part that SolidCraft refuses no longer takes the whole build with it: Promptline grounds, glues and joins only the parts that SolidCraft made, names the refused one and keeps the rest of the model.
- The pictures of a layer glued on another, whose face lies where the other's does, now land on that layer in SolidCraft instead of the layer being refused as "ambiguous".
- A large build in SolidCraft no longer stalls the chat: after five minutes the agent hears how many parts SolidCraft built so far, tells you, and waits with the new tool `wait_for_solidcraft` while SolidCraft goes on. Another call of SolidCraft while it is busy says at once what runs, instead of waiting behind it until the agent gives up.

### Performance

- **Searching a long chat no longer holds up the window.** The search reads the older part of
  the chat that is not drawn yet once, a little at a time, so that the window stays free while
  you type; the next and previous match come at once, and going to a match far up draws the
  chat up to it in one go.
- **The agent reads a large drawing in pages it can take.** `export_svg` names each picture by a
  key with its size instead of holding all its data, 39 MB in a large project, and says how
  to read less where the SVG is still too long; `list_parts` lists
  150 parts at a time and `list_plates` the first 200 objects of a plate, each saying how to
  get the rest. `get_view` no longer draws the canvas
  anew when it changes nothing, a wait of seconds in a large project, and the comparison of the
  raster methods no longer sends the window the whole drawing with all its pictures.
- **Switching tabs is quicker with a long chat.** A tab shown again sends the window only the messages of its chat that came since, instead of the whole chat with its pictures each time.
- The check of a design with an assembly is several times faster: whether the pins fit their holes and the fingers their slots, Promptline now tells in a fraction of a second where a model of 156 parts with wheels of thousands of points took seconds, after each turn of the chat too.
- **Work on pictures no longer holds up the window.** Bringing a picture to 500 PPI, making it larger, engraving it, cropping it, clearing its background, cutting it to a part, tracing it, vectorizing it, making a layered picture or a depth map of it, and the contour of a sticker now run in the background. The canvas keeps drawing and the chat keeps taking your typing while they work, also with dozens of large pictures in the drawing. The pictures that they make are the same as before.
- **Pictures become sharp at 500 PPI about twice as fast.** The model that makes a picture larger and sharp now works on several parts of it at once, as many as your computer has cores to spare, at most three. The picture is the same as before.
- **The price of a large drawing on several devices follows each step sooner.** The inspector reckons again only the steps whose objects, layers, devices or rates a step changed, instead of making the job of every step anew each time.
- **Saving the plates for xTool Studio takes half the time.** The pictures of the O1's print passes
  are made side by side, a few at a time, and several plates are packed at once, with the very same
  files: a large project of ten plates and 14 files went from 11 s to 5.5 s, and from half a minute
  to 8 s on a busy computer.
- **A PNG export no longer holds up the window.** The picture of the artboard is drawn and encoded
  beside the window, byte for byte as before, so the canvas and the chat keep answering while a
  large drawing takes its seconds.
- SolidCraft builds outlines of many short lines, such as wheels and rounded corners, up to five times faster: Promptline sends them as fewer lines within 0.01 mm. A model of 156 parts went from 214 s to 125 s without the window, and its design file now keeps its model, so that SolidCraft no longer computes it again when it opens the file.

## [1.34.5](https://github.com/Dennis-Otto/promptline/compare/v1.34.4...v1.34.5) (2026-12-16)

### Performance

- **Assembling, checking the fit and unfolding into paper take a fraction of the time, with the very same results.** Assembling the parts of a large plate in 3D, which took a minute for a thousand parts, takes a second; the check of how the parts of an assembly fit looks only at the parts beside each point, not at every part. Unfolding a model of 20,000 triangles into a net for the C1 takes about half the time, and a detailed net of 1,000 faces about a third: the model is cleaned up and simplified in fewer steps, and of the ways tried only those that could be the best are laid out with their tabs. Every part, fit, net, tab and fold line stays exactly as it was.
- **The 3D view turns smoothly also with thousands of parts lying flat.** The parts of plain wood are drawn together in one go instead of each by itself: a design of 10,000 parts turns at 56 instead of 18 frames a second, and its view opens in 9 instead of 17 seconds. Parts with engravings or pictures are drawn as before, and every part looks the same.
- **The 3D view opens in seconds, also for a large design with many photos.** With 45 photos of 500 PPI on 500 parts it took three minutes to open, and as long again after each change while it was open; now it opens in about three seconds and follows a change in a fraction of a second. The model of the design no longer carries the photos: the window draws each from its drawing, decoded only as large as the face shows it, and the phone loads each once by itself. An edit makes again only the parts it changed, and the view keeps the shape and the pictures of the others. The plates of thousands of parts are worked out in a fraction of the time, which also speeds up the check of an assembly and the build in SolidCraft. What the view shows, and what SolidCraft builds, stays exactly as it was.
- **An assembly guide of a design with thousands of parts lists them in a second.** The picture of each part looked through every object of the design; it now finds the layer of each of its objects at once, so a guide of 10,000 parts takes 1.8 s instead of 16 s, with the same pictures.
- **Photos of the X1 and scans of the C1 and the O1 no longer hold up the window.** The photo of the
  bed made straight and the material found on it, each photo of a detail photo, a scan of the C1
  laid on its mat and the strips of the O1's scan stitched onto its board now run beside the window,
  with the very same results, so the window, the chat and the live progress keep answering while
  they take their seconds.
- **Promptline Lite follows the computer at once, also with a large drawing.** A change of an object on the computer reaches the phone as that object alone, a few hundred bytes, where the phone used to load the whole drawing again, megabytes with many pictures, and took seconds to draw it. A message written on the phone reaches the agent within half a second, the words of the agent's answer appear on the phone as the agent writes them, and a long chat opens its older messages without a pause.
- **Promptline Lite loads the pictures of the canvas as large as it shows them.** Each picture comes as large as the screen of the phone shows it, those in view first, and comes larger only as you zoom in on it: a drawing of many large pictures loads a few MB where it loaded tens, in about half the time. Moving the canvas with a finger is smoother, the sketch pad opens over a large drawing in seconds where it took most of a minute, and photos for the chat are made smaller without holding up the page.
- **Promptline Lite listens again at once after the phone slept, and spares its battery.** A phone that wakes up or comes back into the Wi-Fi is up to date within a moment and gets the drawing again only when it changed meanwhile. While nothing changes, the page sets no timers of its own and nothing on it moves, and the page itself is a fifth smaller.
- **The window keeps answering while an animation of SolidCraft is made into a GIF.** The GIF of a long turn round the model or of the steps of a guide, up to 15 seconds of work, is made in the thread of the long work, and the frames are cut out of SolidCraft's window one after another with the window answering between them; before, Promptline stood still for all of it.
- **Promptline starts sooner.** Its window shows and takes input about two seconds sooner on a busy computer: the app reads its code as one file instead of hundreds, and the part that looks for updates loads only when it looks.
- **Each step of a large drawing takes less time.** Undo, checkpoints and the steps of plates no longer read again the pictures that come back as they were, megabytes each, and the layer of every object is found in one pass. Moving a picture sends the window its position, not its pixels again: 1 KB instead of 775 KB, and moving all pictures of a large drawing a few KB instead of 67 MB. The order of the cuts that the inspector offers took seconds as a drawing of thousands of cuts opened, and its price a third of a second at each step; both take a fraction of that now. Every result stays as it was.

## [1.34.4](https://github.com/Dennis-Otto/promptline/compare/v1.34.3...v1.34.4) (2026-12-16)

### Performance

- **The chat answers sooner and streams smoothly.** Claude Code now starts as you click into the
  chat field, so your first message after starting Promptline, after the stop button or in
  another tab no longer waits seconds for it to start and load its tools. A long answer streams
  without stutter: the words that arrive within a frame are drawn together, and only the
  paragraph that is still growing is drawn again. The pictures that `render_preview` shows the
  agent are about half as large, which makes every later request of a long chat lighter.
- **The agent's steps show at the pace of a large drawing.** Where the window takes longer to draw a
  change than the agent takes to make the next, as with a large drawing, it draws the newest change
  with the next frame instead of every one in turn, so that the window no longer falls behind the
  agent by many seconds. The pictures that the agent asks of the window and the shapes that it
  combines no longer send the window the whole drawing with all its pictures, which it has already.
- **Opening and saving for xTool Studio no longer holds up the window, with the very same files.**
  The project for xTool Studio is now made beside the window, and its pictures are packed side by
  side on several cores instead of one after the other, so a large project with many pictures
  opens in xTool Studio and saves its plates sooner while the window keeps answering. Each file is
  byte for byte the one it was before. The DXF export is made beside the window too.
- **Print passes and alignment marks are quicker on large drawings.** The pictures of print passes
  are read beside the window when they go to xTool Studio, when their masks are measured and when
  the chat previews them, and placing alignment marks on a plate no longer searches every layer
  for each object.
- **A nesting shows each try without copying the whole drawing.** While a nesting, a series or a
  detail photo searches, the window gets only what each try changes, not every picture of the
  drawing ten times a second, so large drawings stay smooth while they are nested.
- **Projects with many pictures save and open faster.** The project file keeps each picture as a file of its own inside it, stored as it is, instead of as text in the drawing that the zip packed again with every save and every copy for recovery. A picture that the drawing and the chat both use is in the file once. Projects saved by this version open only in this version and later ones; older versions say that a newer Promptline opens them. Every export stays the same to the byte.

## [1.34.3](https://github.com/Dennis-Otto/promptline/compare/v1.34.2...v1.34.3) (2026-12-15)

### Bug fixes

- **The canvas no longer stops with "memory access out of bounds".** With many large pictures the canvas could run out of memory, after which Promptline said that it couldn't start its canvas, and the window and the agent's tools stopped working. The canvas now takes far less memory, and if its graphics engine still breaks it starts again by itself, says so once, and draws your drawing again. A window whose page crashed loads it again, with your drawing and the chat.
- **Varnish and white prints are no longer made sharp by the AI model.** A picture whose O1 print passes print only white, varnish or a relief is brought to 500 PPI without the model, which took a processor core for minutes on each such picture.

### Performance

- **Each step in a large drawing takes a fraction of the time it took.** In a drawing of 10,000 paths and 47 pictures, the plate bar counted its plates again after every step and took 11 to 14 seconds; it now takes about a tenth of a second. Moving an object takes about 6 instead of 20 to 28 milliseconds before the window gets it. Each step looks only at what it changed, not again at every object for those that follow a side, run along a curve or are pinned. The check of a large drawing takes about a third of the time. Saving no longer draws the whole drawing again in the window. The copy for recovery is no longer packed again every two minutes while nothing changed. Every result stays as it was.
- **The window stays quick with many large pictures.** A drawing with dozens of pictures at 500 PPI made the window slow: the chat lagged, a step of the agent took tens of seconds to show, and a preview for the agent took 17 seconds. The canvas now shows each picture at the size that you see it, decoded in the background, and keeps it for the next drawing. Opening such a drawing, steps of the agent, typing in the chat and previews for the agent are fast again, and the window uses far less memory. Exports still use every picture at its full 500 PPI.

## [1.34.2](https://github.com/Dennis-Otto/promptline/compare/v1.34.1...v1.34.2) (2026-12-15)

### Performance

- **Less waiting for photos, scans and nesting, with the very same results.** Joining the nine
  photos of the X1's close camera into one takes about half the time, and cutting around print
  about a third less. Making photos of the bed straight, finding the material on them, reading
  the C1's scan, tracing the blanks on the O1's board and nesting parts on a sheet are faster
  too: their loops over the pixels take fewer steps. Every pixel, outline and layout stays exactly
  as it was.

## [1.34.1](https://github.com/Dennis-Otto/promptline/compare/v1.34.0...v1.34.1) (2026-12-15)

### Bug fixes

- **Promptline Lite opens its chat at once, also with a large drawing.** The phone used to load the whole drawing with every picture in it before it showed the chat, which took tens of seconds with a drawing of many large pictures. Now the chat comes first, within a moment, and the canvas follows: each picture comes by itself as the canvas shows it, at most 2048 pixels on its longer side, and so does the photo of the bed or the scan. The phone keeps them, so opening the page again or a change of the drawing loads only the new pictures.

## [1.34.0](https://github.com/Dennis-Otto/promptline/compare/v1.33.0...v1.34.0) (2026-12-15)

### Features

- **The chat traces blanks too.** `trace_blank` traces a blank on the scan of the O1's board or the C1's mat, at a point in mm or every blank, and returns its outline, its lines, arcs and curves and how far its rim lies from it in mm. `fetch_o1_scan` tells the same of each blank. `put_picture_on_part` and `make_jig` refuse an outline drawn by hand on a scan and name `trace_blank`.
- **The exact outline of every blank on the O1's board** *(experimental)*. Each scan of the board, fetched or started, finds each blank along its rim at the scan's full 10 pixels per mm, to a fraction of a pixel, whatever lies there: wood, card of every colour, grey near the board's, metal, mirror, frosted and clear acrylic, glass, film with bubbles, leather, cork, slate, printed material and material with holes. Its shape is fitted by lines, arcs and smooth curves; on thick material it is the edge of the top face. On synthetic scans the outline lies within 0.1 mm of the true one on nearly every material, and on a real scan of a clear acrylic night light within 0.04 mm of its rim. The series on the board take these outlines.
- **Blanks grow exact on the canvas.** While a scan is searched, the canvas shows each blank's outline orange as found roughly, blue as its rim is followed and green once fitted. The search runs in a thread of its own, about 2 s for the large board, and says how long it took.
- **Trace blank with one click** *(experimental)*. Where the scan missed a blank or isn't sure of it, as the sheet of the O1 says, *Trace blank* and a click on the blank, or on its rim, follow its rim round that point alone. Its outline comes as a green helper marked as traced, and the blank becomes a piece of the bed for the series, as one step that undo takes back.

## [1.33.0](https://github.com/Dennis-Otto/promptline/compare/v1.32.0...v1.33.0) (2026-12-15)

### Features

- **One design onto many blanks on the O1 (experimental).** Lay keychains, coasters or tags loose on the O1's board
  and scan it. *Place on blanks* in the O1's sheet puts the selected design onto each blank, in its middle and turned
  as the blank lies, smaller where it doesn't fit. A design placed on one blank first goes onto every blank of the same
  outline the same way, as xTool Studio's batch fill does. The canvas shows the blanks outlined and each copy gliding
  onto its blank, and undo takes it all back in one step. The chat does the same with `place_on_blanks`.
- **Cut on the X1 first, then print on the O1 (experimental).** Lay the parts that the X1 cut loose on the O1's board,
  any way round, and scan it. *Print onto cut parts* tells each part by its shape, also turned or touching another,
  and lays its print exactly onto it: no marks, no burnt printed edges. A part turned over gets no print, and the sheet
  says which one to turn over, which parts are missing and which outlines are no part. The chat does the same with
  `print_onto_cut_parts`, which refuses without a scan and says how to get one.
- **Jigs for series on the O1 (experimental).** *Make a jig* draws a jig for the X1 with a pocket for each blank that
  the O1's board takes: some room round the blank, a notch to lift it out, a corner cut off so that it lies only one
  way round, and an L-shaped corner stop for the board's corner. *Print into the jig* puts the design into every pocket
  for one print job, where the scan finds the jig or against its stop. Saved as a template, the jig stays a jig. The
  chat does the same with `make_jig` and `fill_jig`.
- **One sheet for printing and cutting.** In a drawing with a plate on the O1's board, *Nest on One Sheet* under
  *More › Arrange* nests the selection within the sheet that the O1 and the X1 both take, 330 × 320 mm on the large
  board, and marks its corners. The O1 then prints and the X1 or the C1 cuts the same layout. The chat does the same
  with `nest_objects` and `sheet`.
- **Align to print, and the prints on the material.** For a second print on an object that the O1 printed before, *Align to print* finds the first print on the board's scan and lays the picture onto it, turned by up to 3° and moved by up to 12 mm, as one step, and says how far parts of it still lie off. *On material with white* and *without white* show all prints over the scan of the board, as UV ink covers it.
- **The chat makes prints on top of each other too.** `add_print_pass`, `update_print_pass`, `set_pass_mask` (colours picked at points in mm, brush strokes, holes filled), `list_print_passes`, `preview_print_passes`, `align_print_to_scan`, and `open_in_xtool` with `print`. A night light takes three calls. A shape that the agent fills white on a layer that prints on the O1 is refused, and the refusal names the print passes.
- **Where a print of the O1 prints, picked on the canvas.** Each print has a mask on the picture's own pixels: a colour picker that takes a colour off or adds it, as a magic wand with a tolerance, a brush, and fields that fill holes such as the light middles of stars, remove specks, grow, shrink and smooth the edge. The canvas tints the mask as it changes. White and varnish go into the file as a picture with clear pixels where they don't print, never as a shape filled white, which xTool Studio would print as an outline.
- **Presets for acrylic, varnish and UV-DTF on the O1** *(experimental)*. *Acrylic from behind (night light)* prints the colour mirrored on the back of clear acrylic, then the white behind it, its edge 0.2 mm inside the colour. *Colour · White · Colour* is for clear material seen from both sides. *UV-DTF sticker* and *UV-DTF sticker with gold foil* print colour on white, then gloss varnish or the varnish that gold foil sticks to. Each print also takes glossy or matte varnish, raised white or varnish up to 7 mm high, a relief from the picture's depth map, and white made 0.1 to 0.3 mm smaller.
- **Each print of the O1 is a step where the X1 cuts the plate out after.** A night light on acrylic shows *1 · O1 prints pass 1*, *2 · O1 prints pass 2* and *3 · X1 cuts* on the bar of the steps. Each print opens alone with its inks and counts with its own height under the cut. The ink of the price counts each print only where its mask prints, measured a moment after each change. *Experimental*: no real O1 printed it yet.
- **Prints on top of each other on the O1** *(experimental)*. A picture on a plate of the O1 prints more than once on the same object at the same place: colour, then white only where it is needed, then varnish, each a print of its own. All of them come from the one picture, so they lie exactly on each other. The inspector of the picture shows *Prints on the O1*: a row for each print with its ink, an eye, its order, and *Open in xTool* for each, or *Open all in xTool*, which opens a project of xTool Studio for each print, its ink set, named such as *Night light – Print 2 (White)*.
- **Papercraft for the C1, the X1 and the O1.** Mountain folds are orange and valley folds blue. The C1 cuts the net, presses its folds with its embossing tool and prints the numbers in ink, on its mat, A4 or A3. The X1 cuts, engraves the folds lightly or perforates them, and engraves the numbers. The O1 prints all of it as lines. The paper is sized, or as large as the sheet takes it, and nested onto as many sheets as it needs.
- **Printed papercraft.** The faces of a papercraft net can be printed by the C1 or the O1: each in the model's colour or one colour shaded by where it faces, or with the pictures of an OBJ file. The print reaches a little past the edges, so that no white shows where the knife strays.
- **Papercraft from 3D.** *Papercraft…* in the *+* of the tools, and `unfold_model` in the chat, unfold a 3D model into a paper net without overlap: a box, prism, pyramid, cylinder, cone, icosphere or low-poly ball of a few numbers, an STL or OBJ file, SolidCraft's open body or the drawing's 3D view. A detailed model is simplified to the faces asked. The net takes as few pieces as fit the sheet, with one glue tab on each cut edge and the same number on both sides of it. The canvas shows each piece as it is laid.

## [1.32.0](https://github.com/Dennis-Otto/promptline/compare/v1.31.0...v1.32.0) (2026-12-15)

### Features

- **The chat aligns to marks too.** `add_alignment_marks` adds or removes the marks, and `align_to_marks` lays the cut lines onto the print on the X1 or the C1, with the same windows and the same live steps. `open_step_in_xtool` and `open_in_xtool` say when they added marks, or how far to move a design whose marks don't fit on the board.
- **Print on the O1, cut on the X1 or the C1, by alignment marks.** As in xTool Studio's multi-device mode, opening the O1's step in xTool Studio adds three marks beside a design of the O1 that has lines cut after the print, which the O1 prints with it. Lay the print on the X1's bed or the C1's mat anyhow: *Align to marks* on the cut's step of the bar of the steps, or in the sheet of the X1 or the C1, finds the marks on the overview photo, then exactly with the close camera once you let the head move, or on the C1's scan, and turns and moves your own cut lines onto the print, live on the canvas, as one step, less the offset kept between the devices that the cut's step adds back. Then open the cut in xTool Studio as usual. Nothing moves where a mark is missing or the marks don't lie as drawn. Without marks, *Cut around print* works as before.

## [1.31.0](https://github.com/Dennis-Otto/promptline/compare/v1.30.0...v1.31.0) (2026-12-15)

### Features

- **Every tool of the C1.** On the artboard of the C1, the row of a layer chooses its tool: the fine-point, deep-cut, craft and rotary blades, the ultrasonic knife, embossing, the hot foil pen, the pen and the ink, each with xTool Studio's values; the export gives them to xTool Studio, and the check says which tool takes which shapes. *Experimental*: not yet run on a C1.
- **A name in foil on a card, an address in ink on an envelope.** The sheets of a card and an envelope, and `add_folding`, write words on the front in a single-line font. *Experimental*.
- **Bleed for print and cut.** A sticker's picture runs 1 mm beyond its cut unless set, so that no white rim shows. *Experimental*.
- **Vinyl in several colours.** *Vinyl…* cuts each colour on its own layer and plate, with the same marks or frame and its own weeding. *Experimental*.
- **Heat transfer vinyl and transfer paper.** A layer of heat transfer vinyl, or of transfer paper for light or dark fabric, is mirrored in the export where it must be, and says how it irons. *Experimental*.
- **Iron-on templates.** *Iron-on Template…* cuts a template of baking paper for each colour, with a window for each piece and stencil numbers, for a T-shirt, a bag, a pillow or a cap; the chat adds a guide of one page. *Experimental*.

### Added

- **The chat makes a project on several devices too.** `list_steps`, `set_step`,
  `open_step_in_xtool` and `measure_device_offset` do what the bar of the steps and the sheet of the
  offset do, and `estimate_price` gives the time of each device and the ink. The agent can't open a
  step before the print it cuts is done unless you said so, and `open_in_xtool` no longer sends a
  plate of several devices whole.
- **Checks across devices, as xTool Studio makes them.** The check warns where a laser cuts a print
  of the O1 higher than 2.5 mm, and refuses one higher than 3 mm for the C1, material thicker than
  the C1's mat holds (3 mm on the adhesive 12-inch mat, 2 mm on the electrostatic one), and a step
  opened or done before the step that its material goes through first.
- **Measure the offset between the O1 and the X1 or the C1 once.** *Measure the Offset between
  Devices…* opens a test in xTool Studio that the O1 prints, two scales of numbered line groups and
  three crosses, and then the lines that the X1 scores or the C1 kiss cuts beside them. Enter the
  groups with the greatest overlap, as xTool Studio's calibration of the C1 asks, and Promptline
  moves the jobs of the second device by the offset. A second test makes it finer.
- **The time and cost of each device in the price.** Where the O1 prints or the C1 cuts, the price
  in the inspector and *Prepare an Order* give the time of each device: the laser's job time, the
  O1's sweeps over the print and the C1's lines at the speed of its blade. The O1's ink counts too,
  from the area that colour and white cover, priced by the bottle as xTool Studio prices it; the
  settings keep the price of each bottle.
- **A project on several devices goes step by step.** Draw a print and its cut on one plate, and
  each layer goes to its device by itself: the O1 prints, the X1 or the C1 cuts it out. A bar above
  the canvas shows the steps in order, such as *1 · O1 prints → 2 · X1 cuts*, each with its own
  *Open in xTool Studio* that opens only that device's job, its state (open, opened in xTool, done)
  and a box to tick once the device made it, and it names the device that comes next. On a plate of
  the O1 you choose whether the X1 or the C1 cuts, and the mat of the C1. Opening a step before the
  print it cuts is done asks first.

## [1.30.0](https://github.com/Dennis-Otto/promptline/compare/v1.29.0...v1.30.0) (2026-12-15)

### Features

- **Contours that cut the inside too.** A contour or a sticker cut around a picture can now cut out its holes as well,
  such as the inside of an "a": tick *Inside too* beside the contour, or ask the chat, which does it in one step
  instead of several. Specks smaller than 1 mm², which the smoothed edge of a picture can leave, are left out of every
  contour of a picture, so that the laser cuts no dots.
- **The chat agent places an icon on a plate.** The position of an icon now counts from the
  corner of the plate shown, or of a plate the agent names by its number or name, as for the other
  shapes. Before, an icon asked for "10 mm from the corner of plate 2" landed on the first plate.
- **The chat agent puts a text into free space.** Asked for a text "centred in the free space of
  the lid" or "top left with a margin of 5 mm", the agent names the part, a closed shape or a plate,
  and the text goes into the free space there: clear of the edge, of holes and of what lies there.
  Where it doesn't fit, the agent learns how large the free space is and can make the text smaller.
  Before, it had to work out the coordinates itself.
- **Components of xTool Studio come in.** A component in a project of xTool Studio or xTool Creative Space, such as a puzzle that it made, opens in Promptline as a group of its parts, each where the component puts it and with the component's settings. What still stays out, such as a model of a canvas in 3D or a component whose file holds no parts, the note after the import names.
- **Assemble in 3D by itself.** *Assemble in 3D* puts the parts together by their joints in one step: the panels of a box, its hinge, latch or lock on it, and plates by their slots and tabs. The 3D view opens and you watch the parts come together; the chat does it in one call and can build it in SolidCraft too.
- **Which laser modules suit a material.** The menu of the modules in the layers panel marks a module that xTool Studio recommends nothing for on the drawing's material, such as the fiber or the MOPA on plywood, or the diode on acrylic, as the X1's own extension of xTool Studio says. `set_laser_modules` names those layers as `unsuited`, so the agent tells you. Promptline adds no values that no source gives: none are published for the diode, the fiber or the MOPA on poplar 4 or 6 mm, birch plywood 6 mm, slate or anodised aluminium, and a material test finds them.
- **The X1 and the O1 in one project.** Each plate can be made on a machine of its own: the X1, the C1, or the O1 on its large or small board. Show a plate and choose its machine in the inspector, or in the sheet *xTool devices*, or ask the chat (`set_plate_machine`). The plate takes the working area of its machine, and its check, processes, nesting and file for xTool Studio go by it, so a box of wood on the X1 and its printed lid on the O1 check cleanly in one project. The bar of the plates names each plate's machine where they differ. Projects of before keep one machine for every plate.
- **Engrave a plate on both sides as two jobs.** **Engrave Both Sides** in the inspector of a plate, or the chat's `set_plate_back`, puts a plate for the back right after it. The back's plate shows the front's parts turned over in blue, with the blank and the line it turns about, so the back's engravings land on the right spot. The front's job cuts the blank out of the sheet last (*Jig*) or scores four corners round it (*Frame*); the back's job engraves the back and then cuts the parts, turned over too. Choose *Turn Sideways* or *Turn Upside Down*. The files for xTool Studio come in order as *front* and *back*, the check warns of an engraving off the blank, and an assembly guide starts with a step that turns the blank over, with its picture.
- **Cut around print on the X1's photo and the O1's scan.** Material printed before, such as on the O1, gets a cut line around each printed shape where it lies: *Cut around print* in the sheet of the X1 works on the photo of the bed or the detail photo under the drawing, and the one in the sheet of the O1 fetches the last scan of its board from xTool Studio and cuts in the same step. The photo lies in mm on the bed by the calibration of the camera, so the lines lie on the print; a hole that shows the honeycomb, or a white magnet, is no print. The chat's `cut_scan` takes `from`: `c1`, `o1` or `photo`, and picks the X1's photo or the O1's scan by itself where the drawing has one.
- **A finding left as it is stays so where the part is drawn anew.** *Leave as it is* in the check and `acknowledge_findings` keep the place of each finding as well as its key: a finding of the same kind found again within 2 mm stands too, though its parts are new, as when the agent or a tool draws a part again where it was. Moved farther, it shows again; *Show again* takes the places away with the keys.
- **Hinges, latches and number locks.** *Hinge, Latch or Lock…* of the + makes a pin hinge for a lid, a sliding latch or a number lock with your code, as parts to cut from your material, with the play that lets them move. Promptline refuses numbers that leave a web too thin or a fit too tight, in the sheet and in the chat alike. A box can now have a lid on a hinge, and *Living Hinge for a Bend…* cuts a living hinge across a part by the radius and angle of its bend.
- **Scale a kit, keep its slots.** *Scale Keeping the Slots…* of the context menu scales plates such as a plane while their slots stay as wide as your material is thick, so the smaller plane still takes the same plywood.
- **Start a scan of the C1's mat from Promptline.** *Start scan* in the sheet of the C1 pulls the loaded mat through the scanner, as xTool Studio's scan button does. Promptline then lays the new scan under the drawing with the material found. A window of Promptline asks first. Nothing is cut.
- **The chat starts scans too.** `fetch_o1_scan` and `fetch_c1_scan` take `start`, which scans anew the way *Start scan* in the window does. The window of Promptline asks first, and the canvas shows the steps. The agent scans only when you ask for a new scan; otherwise it fetches the last one.
- **Start a scan of the O1's board from Promptline.** *Start scan* in the sheet of the O1 scans the board that lies in it, as xTool Studio does. The O1 goes home, measures how high the board stands and runs its scanner over the board. Promptline stitches the strips by the O1's calibration, and the scan lies under the drawing with the material found, the artboard that board. A window of Promptline asks first and names the board. Nothing prints. *Fetch last scan* takes the newest scan, Promptline's or xTool Studio's.
- **Live steps and clear refusals for scans.** While the O1 or the C1 scans, a bar above the canvas and the sheet show each step: home, the height, the scan, fetching and joining the strips, with how many are done. Promptline checks the device before the window asks and says what stops the scan, in German and English. It refuses an open lid, a board for textiles, a busy device, no mat loaded, a measurement that failed and a scan that never came.
- **Shorter or longer stakes.** *Stretch…* of the context menu makes a path longer or shorter at a cut, such as the stakes of a cake topper, also of one that you imported. The chat does the same with `stretch_path`.
- **The check finds webs too thin and holes that don't fit their pins.** A web of material between two cuts of a part that is too narrow to hold, as a hole too near the edge or two holes too near each other, is now a warning with its place, before it breaks or burns through: the least web is 80 % of the thickness of the material, at least 1.5 mm, and the kerf besides, so 2.55 mm for 3 mm plywood. Once the parts stand in 3D, the check also names a hole smaller than the axle or pin through it, which doesn't go in, and one that it fills only in part, such as a square axle in a round hole, which turns loose. The agent hears of both after its turn, and *Build in SolidCraft (3D)* names the pins too.

### Added

- **White print and burns, for Cut around print on the X1.** The photo can't tell white print
  from a white magnet, nor black print from the burn of an earlier job. Two boxes under the button
  say which: *White print too* cuts around print lighter than the material as well (take the
  magnets off first), and *Leave burns* leaves black and brown marks uncut, black print with them.
  The chat's `cut_scan` takes the same as `light` and `burns`.

### Bug fixes

- **Apart, every part moves.** The view apart, in `show_3d` and in Promptline's own 3D view, takes every part off the way that its joints let it go: the walls of a box outward, its lid up, its bottom down, a divider up once the walls are off, the wing of a plane sideways out of its slot. A part in the middle of the model, such as the body of a plane, stayed where it was.
- **A detail photo lies where the engraving under it lies.** The close camera's photos landed tens of millimetres off, so a design laid over an engraving on a detail photo missed it. The photo is now turned before it is made straight, as the camera's sensor lies on its side; made straight at the top of the material, at the height that the red dot measured or for its thickness, instead of the plane where the camera was calibrated; and placed in its frame of 130 × 150 mm beside the head, as xTool Studio places its close-up photos.
- **Prints are no 3D parts, and the O1 cuts nothing.** A layer of print and cut no longer makes parts of the 3D model: a print on a part is a mark of its face, and a print of its own a sticker. On the O1, which only prints, the check no longer names its lines as open cuts, crossings or details too fine to cut.
- **The detail photo of the X1 looks like one photo.** Its photos of the close camera no longer
  show twice where they overlap: their light blends across the whole overlap, and their fine
  detail meets in a sharp seam in its middle. Once all photos are taken, Promptline matches them
  where they overlap and corrects how high the material lies and where the head stopped, so the
  seams meet within some 0.2 mm, even where the material lies a few mm higher than said. The head
  rests 1.5 s before each photo, as in xTool Studio. While it runs, the canvas shows each photo
  where it lands, and the bar above it, or Escape, cancels it.
- **Print and knots on the material no longer count as off it.** A mark of colour on a piece that the photo of the bed found, such as print or a knot of the wood, used to be a hole in the material, so that parts over it were "outside the material". Such marks now belong to the piece, as its grain does; a hole that shows the honeycomb, a burn and a holder stay outside it.
- **A slider of the adjustments of an engraved picture keeps the value that you let go of last:** where you let go of it twice in a row, the second value could get lost while the picture of the first was still on its way, and the picture stayed at the first.

### Fixed

- **Assembly guides and the chat agent's pictures survive a restart.** They now live in
  Promptline's own data folder instead of a temporary folder that the system empties, so a chat
  opened again still offers its guides to download, edit and show on the phone. Guides of earlier
  versions move there when their chat opens, and their old paths keep working.
- **The chat agent waits for your choice of a picture.** Of the drafts in a slideshow, the agent
  now places only the one you took with *Use This One*, or one that you named in the chat, such as
  "take the second one". Before, it sometimes placed a draft of its own choosing.
- **Combined shapes stay in their group.** Union, subtract, intersect and exclude, in the window
  and from the chat, keep the name and the group of the bottom shape, so a combined piece of an
  imported design stays part of it. A group that only the other shapes were in goes with them.
- **Deleting all of a group removes the group.** Deleting the last objects of a group in the window
  now removes the group as well, as the chat agent's delete does, so an import afterwards gets its
  own name instead of "… 2". Undo brings the group back.
- **The live video button no longer shows without an X1.** The button for the live video in the
  status bar showed even where no X1 was paired; the status bar now keeps every button it hides
  hidden, the photo and material detection toggles too.
- **WebP pictures work like PNG and JPEG.** A WebP sent in the chat, loaded from a link, made by the
  picture model, imported or dropped onto the window now comes in as the PNG or the JPEG that the
  window makes of it, so the chat agent can show, place and trace it. Before, the chat accepted a
  WebP but the agent couldn't show or place it, and *Import* didn't offer it. The example photos of
  a material take a WebP too.
- **The chat agent waits for your choice everywhere it uses a new picture.** Laying a picture on a
  part, a guide's cover and step pictures, and the style of the project now take only the draft
  that you took with *Use This One*, or one that you named in the chat, just as placing a picture
  on the drawing already did. A guide names every picture that still waits for your choice at
  once.
- **Exports, 3D views and new pictures survive a restart.** The files that the chat agent exports
  for you, its views of the 3D model and the new pictures of the picture model now live in
  Promptline's own data folder instead of a temporary folder that the system empties. A chat
  opened again still offers its exports to download, still lets you choose of its slideshows, and
  the agent still finds its views. Files of earlier versions are copied there when they are read.
- **Cut around print finds print at the edge of the material.** On a photo of the X1, print
  that reached the edge of the board was taken for a clamp and left uncut. It is cut around now;
  a clamp that reaches over the edge, and a holder lighter than the material, still are not.
- **A height measured with *Photo with Height* in the window holds for the chat too.** The window
  now keeps what the height was measured on, as `capture_bed` does, so the chat agent's next photo
  of the same material on the same bed lies at that height without moving the head again.
- **Open in xTool Studio shows the new state every time.** xTool Studio only brings a tab to the
  front when it gets a file that it has open already, so opening a changed design again showed the
  old state until you closed its tab yourself. Now each changed state opens from a file of its own,
  *Name (2)*, *Name (3)* and so on, in a new tab of xTool Studio, for the button, the menu, the
  sheet of the laser and the chat agent alike, on the X1, the O1 and the C1, both sides of a plate
  included. Promptline says so once, in the chat or in the agent's answer, and you may close the old
  tab. The same design opened again still opens its file and its tab, and the files of earlier
  states stay as they are.

### Performance

- **Toggling the bed photo from the chat answers in a few lines.** When the chat agent shows,
  hides or keeps the photo of the bed, it now gets a short answer with how much material and how
  many holders were found, instead of 55 kB of outlines that it didn't need. It reads the outlines
  when it needs them.
- **Font previews stay drawn.** When the fonts of the computer arrive and fill the font menu again, the previews it
  already drew stay, instead of each being read and drawn once more, so the menu of the cake topper and of a text shows
  them sooner.
- **The fonts of the computer at once.** The list of fonts, in the window and for the chat, no longer reads every font
  file at each start: Promptline keeps their names between starts and reads only the fonts that were added or changed,
  so the list comes in a few hundredths of a second instead of seconds, and a font installed meanwhile shows up too.
- **The chat agent reads the drawing in smaller pieces.** Reading the document answers with at
  most about 20,000 characters, where it could take 59,000: every property of every object now
  comes a page at a time, a page stops before it grows too long, and long path data comes only
  when asked for. The agent still reaches every object and property, and its context lasts longer.
- **A second photo of the bed keeps its height.** `capture_bed` asks for no confirmation and moves no head when the height that the red dot measured still holds: the same material, and the same pieces in the same places on the photo, each within 2 mm. It says so, with the height, and says why when it measures again. `measure: true` measures all the same. A photo took 147 s with the measurement; a second one now takes as long as a plain photo.
- **Combining many detailed shapes in the background.** Uniting or subtracting many detailed shapes, such as the outline of a plane, no longer freezes the window or runs into the 60 s limit: workers do it, the bar above the canvas and the agent's row in the chat say how many pairs are done, and the canvas shows the shapes combined so far. The result is the same as before, as one step that undo takes back. 32 detailed stars took 32 s with the window frozen all along; now 28 s, while the window keeps drawing; 64 stars, which ran out of time, take 53 s.
- **Previews with the bed photo send only what they show.** `render_preview` sends the window only the part of the bed photo that the preview shows, at the density that it needs, instead of the whole photo on every call, and none where the preview doesn't show the photo: 5 to 165 KB instead of 1.5 to 2.5 MB. Where the window decoded the photo again for each preview, a preview takes 280 to 350 ms instead of 480 to 680 ms.
- **3D views of SolidCraft in a tenth of the steps.** `show_3d` shows and hides the parts and their engravings in one step each instead of one by one, measures the model and fits the camera once for all views of a build, and makes its picture while the next view takes its own. A step of a guide of a model of 30 parts takes some 25 steps of SolidCraft instead of some 290; the parts one after another, 100 instead of 1775. What the views show stays the same.
- **Building in SolidCraft again is quick.** When the chat or *Build in SolidCraft (3D)* builds a design again, SolidCraft builds only the parts that changed since the last build, in the same tab, and keeps the others as they were built; the joints and the check of the whole model come again. The chat and the window say how many parts were built anew and how many kept, such as *Rebuilt 1 part, kept 3 as built*. Where SolidCraft no longer has the last build open as it was built, as when you changed it there, everything is built anew in a new tab, as before.
- **Selecting a very large path is instant again.** The inspector counts how many more of a
  selected part fit in the background now. A path of thousands of traced shapes, as Combine makes
  of a traced picture, stood the window still for 1.6 to 4 s when selected; now for at most
  0.2 s, while the count grows beside it.
- **A very large picture no longer freezes the window.** A picture of 300 × 300 mm at 500 PPI,
  5906 × 5906 pixels, is now decoded in the background: its box shows faintly for the moment that
  it takes, and the window keeps answering. It stood still for 0.35 to 0.63 s; now the longest
  pause is 0.06 to 0.24 s, and zooming in close the first time takes another 0.1 to 0.2 s.
- **Drawings with many pictures draw and preview quickly.** The window kept at most 16 pictures
  decoded, so a drawing with more decoded every picture again for each drawing and each preview of
  the chat. It now keeps as many as fit into 768 MB: a preview of 24 pictures took 355 ms each
  time, now 60 to 100 ms.

## [1.29.0](https://github.com/Dennis-Otto/promptline/compare/v1.28.0...v1.29.0) (2026-12-14)

### Features

- **Generated pictures at 500 PPI.** A picture from ChatGPT that you place on the drawing now lies at exactly 500 pixels per inch of its size, so that the same engraving settings give the same result at every size. Promptline brings it there in the background while the chat goes on: Lanczos makes it 500 PPI in a moment, and where it had to grow, Real-ESRGAN then makes it sharp, as the bar above the canvas shows. The picture as it came stays with the project, and every new size is made again from it, never from an earlier resample. Undo takes a size and its new pixels back as one step, and an export waits until every picture has its 500 PPI.
- **PPI in the inspector.** The inspector shows the pixels per inch of a picture at its size. A photo that you placed keeps its own pixels, with **Bring to 500 PPI** beside them, which keeps it at 500 PPI from then on. A picture too coarse for its size offers the same instead of *Make sharp ×2/×4*. The agent sees the PPI of each picture and can bring a photo to 500 PPI where you ask.

## [1.28.0](https://github.com/Dennis-Otto/promptline/compare/v1.27.0...v1.28.0) (2026-12-14)

### Features

- **A picture cut to a part.** Ask the chat for a texture on a part, such as brushed steel on the side of a plane, and the picture lies exactly on that part, cut to its outline and clear in its holes. Nothing of it reaches the parts beside it, in the window, on the phone and in the files for xTool Studio, and the laser burns nothing outside the outline. The agent draws the part as the picture to start from, so the new picture fits it; **Use This One** with *Place on the Canvas* lays it on the part too. The new tool `put_picture_on_part` cuts any picture to a part or another closed shape.
- **The agent's own pictures start new ones.** A picture that the agent's tools show it, such as a preview of the drawing, is kept as a file of the chat. The agent can now give it to the picture model to start from, as it can a picture that you sent.
- **Drafts one by one.** Several drafts of a picture are made side by side, by ChatGPT through Codex as by the OpenAI API, and each shows in the slideshow as it comes. The first is there after the time of one picture, and the row of the job counts them, such as *2 of 4*.
- **Cancel pictures.** A job of pictures that runs has **Cancel**, in the window and on the phone, and the agent can cancel one too. The pictures that came stay.
- **A format that fits.** A picture comes landscape, portrait or square, as the place or the part that it is for is shaped, and the agent can ask for one.
- **Without a background.** *Without background* under the chat asks for pictures on a clear background. Where one comes on a plain background all the same, Promptline clears it.
- **Styles for the laser.** *Picture style for the laser* under the chat and on the phone chooses line drawing, woodcut, stipple, high-contrast grey, relief or photo for engraving, each tuned to the material and the module that engraves it.
- **Change only this.** Mark a spot of a picture with a brush or a lasso, in the window or on the phone, and say what changes there: only that spot is made anew, and the rest stays exactly as it was.
- **One style for the project.** The first picture that you choose becomes the style of the project, kept in the project file, and later pictures take it along, so that all sides of a piece look alike. Under the chat you turn it off, remove it or choose another.
- **Sharp for its size.** The inspector and the check warn of a picture with too few pixels for its size, and **Make sharp** makes it larger and sharp here on the computer with Real-ESRGAN, as the bar above the canvas shows.

## [1.27.0](https://github.com/Dennis-Otto/promptline/compare/v1.26.0...v1.27.0) (2026-12-14)

### Features

- A long chat opens fast: the window draws its newest part first and the older parts as you scroll up, while the message you read stays where it is. The search and **Pictures and PDFs** still cover the whole chat and go to a place or a picture further back.
- **Undo This Answer's Changes** under each answer of the agent that changed the drawing takes all its steps back in one step, also of an older answer, and **Bring Them Back** brings them back; where steps came after the answer, Promptline asks first. The phone has the same row.
- The chat of the phone loads older messages as you scroll to its top, 200 at a time, and **Show in Chat** of a picture further back loads the chat back to it.
- **Assembly guides step by step on the phone.** The card of a guide in Promptline Lite has
  **Step by Step**: one step a screen with its pictures large to pinch-zoom, its words, its parts
  with their letters and outlines, and its tip or caution; **Back**, **Next** and a swipe; a tick per
  step and *Step 4 of 12*. What you need is one tap away. The phone keeps where you are and the ticks
  for each version of the guide and opens it there again; the screen stays on meanwhile, where the
  browser can keep it on.
- **Edit a guide by hand, or ask the chat.** **Edit** on the card of a guide in the window opens a
  sheet: the title, each step's words, tip and caution, its pictures swapped or added from the
  pictures of the chat, the steps dragged into another order, added or deleted, and the cover.
  **Save** makes a new version with its date, under the older ones of the same name, and refuses a
  step without a picture of its own, saying why. The agent changes a guide the same way with the
  new tool `edit_assembly_guide`, without making it anew.
- **Turn the model in 3D in Promptline itself.** The chat offers the design as a 3D model that you turn yourself, in the window and on the phone, without SolidCraft: each part as the laser cuts it, as thick as the material, its engravings on the right faces. A drag or one finger turns it, the wheel or two fingers zoom, a slider takes it apart, and each hinge or slide has a slider of its own. **Turn in 3D** under each view of the model and **Turn the Model in 3D** in the menu open it too; it follows the design while it stays open.

### Fixed

- **Layers by their names in the chat.** The agent now moves objects onto a layer, and draws the
  outlines of pieces of material onto one, by the layer's name as the panel of the layers shows it,
  not only by its id.

## [1.26.0](https://github.com/Dennis-Otto/promptline/compare/v1.25.0...v1.26.0) (2026-12-13)

### Features

- **The chat sees and changes the view.** The agent of the chat now reads what the window shows: the selected objects, the plate, the zoom and the part of the canvas in sight, and the switches of the status bar. It zooms, fits objects into the view, selects objects and turns the grid, snapping, the outline view and the material preview on or off, as your clicks do, so you watch it happen. What a click can't do, the agent can't either: it can't select an object on a hidden or locked layer.
- **More of the window for the chat.** The agent now duplicates objects and puts them on another layer, brings them to the front or sends them back, copies a layer with its objects, changes the numbers of a polygon, star or living hinge, exports only some objects or saves the export where you choose, saves the project, keeps the artboard as a machine of your own, forgets the measured heights of the bed and deletes an example photo of a material.
- **Place on the material from the chat.** The agent now lays the design, or single parts, onto the material that the photo of the bed found, as Place on Material does: onto the largest piece, or onto a piece it names, one part per piece. It learns the angle each piece lies at.
- **Files from the chat.** Ask the agent for a PNG, an SVG or a DXF, of the whole drawing or of some objects, and the chat shows the file on a card with Download. A PNG of objects is cut to their box.
- **One plate, or one part, at a time.** The agent now nests onto one plate and leaves the others as they are, and opens only some parts of a plate in xTool Studio. Opening the same design again opens its file again, as xTool Studio left it, instead of a new copy each time. Every tool that takes objects now also takes a layer for all of its objects.
- **Kept so by a test.** A test now reads every action of the window, from the menus, the shortcuts, the buttons, the sheets and the inspector, and fails when one has no tool for the agent and no reason why it needs none, such as a dialog that only you answer.

## [1.25.0](https://github.com/Dennis-Otto/promptline/compare/v1.24.1...v1.25.0) (2026-12-13)

### Features

- **PDF and Illustrator files as vectors.** A PDF, or an Illustrator file saved with *Create PDF Compatible File*, comes in as lines and curves true to size, by *Import*, dropped onto the canvas or pasted: a layer for each colour, its pictures where they lie, and each further page on a plate of its own. Text comes in as outlines where the PDF holds its font; text in a font that it only names stays out, and Promptline names it, as it names what it changed, such as dashed lines drawn solid. In the chat, the agent places a PDF that you send the same way, true to size or at the size you ask for, and the export to xTool Studio keeps the sizes and the layers.
- **Draw on a picture of the chat.** **Draw on It** under a picture shown large, in **Pictures and PDFs** of the window or in the viewer of the phone, opens the pad of a sketch over that picture: a picture that the agent made, a view of the 3D model, a photo, of an animation the frame that showed. The list of the pad offers the newest pictures of the chat and the photo of the bed too. The agent learns which picture you marked up, by its key in the chat, and takes your marks as a change of it, such as "make this thicker here", never as a drawing to trace.
- **Texts and dimensions in a sketch.** The pad has a text tool, a click and a few words in the colour of the pen, and a dimension tool, a line with arrowheads and its value, such as *30 mm*, which over the drawing offers the length drawn. The agent reads each text and dimension as a line of its own, over the drawing with its place in mm, so it takes the size you mean, not the size you drew. The eraser and **Undo** work on them, and both tools work on the phone.

## [1.24.1](https://github.com/Dennis-Otto/promptline/compare/v1.24.0...v1.24.1) (2026-12-13)

### Bug fixes

- **The 3D model and its guide, mended at once.** A guide that the chat can't make yet now names every reason at once, with each 3D picture to take anew, instead of one reason per try. The agent no longer takes views of a model whose last build lacked a part or the back of one, which the guide would refuse; a view that finds it says so right away. Rounded corners of a part no longer count as empty slots, a hinge that can't move is refused with a pointer to gluing, a part that the design no longer cuts leaves the assembly without an error, and Claude Code waits up to 15 minutes for a long 3D view instead of giving up after 5.
- **Icons keep their shape.** Many icons of the library, the snowflake among them, came apart and grew, as each of their lines started where the one before ended; they now come in as drawn, in the window and from the chat. The agent names the icon and the new object apart, and a search of several words, such as *christmas tree*, finds the icons that fit some of them.
- **No part on a clamp.** Opening in xTool Studio from the chat waits until the clamps and other holders that the photo of the bed found are kept free and no part lies on one or nearer than the gap. Nesting turns parts a few degrees askew only for a clear gain, and a name that you want 10 cm long is made 10 cm wide.
- **Materials and layer settings the agent knows.** Where a material of Promptline's was deleted from your library, the agent now says so, names the materials just as thick, and restores the library only with your yes. The agent also knows that a layer takes the dot duration and the dpi, and no longer sends you to xTool Studio for them.
- **Pictures in the chat.** A picture that the agent puts in place of an engraved one is now engraved anew with the same settings; before, the engraving went on showing the old picture. The placeholder of a picture still being made is as high as the picture will be. The pictures and assembly guides of a chat stay usable after Promptline starts again. A preview that the busy window draws late now has half a minute, and the agent asks again itself instead of asking you whether the window is free.
- **The agent's batches keep their work.** Many calls of the agent in one go no longer lose everything over a preview that came late: the run goes on and names the call that failed. A layer that the agent empties on the way stays until the end of the run, so a later call can still put things on it. Layers are found by their names too, and a wrong layer or material names those there are.

## [1.24.0](https://github.com/Dennis-Otto/promptline/compare/v1.23.0...v1.24.0) (2026-12-13)

### Features

- **Hide or remove the photo or scan, and the material detection.** Two new toggles in the status
  bar, beside the grid, show and hide the photo of the X1 or the scan of the O1 or the C1, and the
  outlines of the material found on it, each by itself; the settings keep them, and nothing hidden
  changes the export or the job. **Remove the Photo/Scan**, in the menu of a right click on the
  canvas or in the sheet of the laser, takes the photo with all found on it out of the drawing as
  one step that undo takes back. The chat does both with `set_bed_photo`, and the phone follows the
  toggle of the photo.

## [1.23.0](https://github.com/Dennis-Otto/promptline/compare/v1.22.0...v1.23.0) (2026-12-13)

### Features

- **The chat shows a plate.** The agent of the chat can now make a plate the one shown, by its number or its name, as your click on it in the bar of the plates does: the view glides to it, the bar and the name over the plate mark it, and the photo of the bed moves under it. It does so on its own before it works on another plate, so you watch it there. The phone marks the plate shown too and glides to it. The agent learns which plate shows from its list of the plates and from the drawing, and a plate that the drawing doesn't take is refused with those that it does.
- **Tools that take the plate shown.** Opening in xTool Studio from the chat opens the plate shown unless the agent names another, as the menu File does, and the window then shows the plate opened. The agent's look at the canvas shows the plate shown, and an icon from the chat lands in its middle.

## [1.22.0](https://github.com/Dennis-Otto/promptline/compare/v1.21.1...v1.22.0) (2026-12-13)

### Features

- **Zoom in the pictures on the phone.** A picture shown large on the phone zooms with two fingers,
  up to eight times; a double tap takes it in close and back whole, and one finger moves it around.
  The zoom stays while an animation of the 3D model plays, and a swipe on an animation goes to the
  next picture too, as on a photo.

## [1.21.1](https://github.com/Dennis-Otto/promptline/compare/v1.21.0...v1.21.1) (2026-12-13)

### Bug fixes

- **The chat stays at its newest message when a turn ends.** As the agent finished, the answers to send next showed below the chat in the same moment as its last row, and the chat could stop a few pixels short of its end and no longer follow the next messages until you scrolled down. It now stays at its end. The pictures of the README and the website come out the same from run to run as well, so the screenshot bot proposes new ones only when the app changed.

### Fixed

- **The grid on every plate.** The grid of the canvas showed only on the first plate, the artboard itself. Now it lies on each further plate and on the place of each variant beside the artboard as well, in the same sharp lines that follow the zoom. Only the lines that the window shows are drawn, so that many plates at a close zoom stay fast.

## [1.21.0](https://github.com/Dennis-Otto/promptline/compare/v1.20.0...v1.21.0) (2026-12-13)

### Features

- **Projects of xTool Creative Space.** The older `.xcs` files of xTool Creative Space open in Promptline wherever a project of xTool Studio does: by *Open* and *Import*, dropped onto the window, given to Promptline by the system, and sent in the chat, where the agent imports them with `import_xs`. Their paths, shapes, pictures and the outlines of their texts come in where xTool Creative Space draws them, with a layer for each process and the power, speed and passes of each object, as xTool Studio takes them over.

### Bug fixes

- **Long paths of an xTool Studio project.** xTool Studio keeps long paths apart from their objects, and Promptline left those out when it opened or imported a project. They come in now.

## [1.20.0](https://github.com/Dennis-Otto/promptline/compare/v1.19.1...v1.20.0) (2026-12-13)

### Features

- **Pictures and PDFs on the phone.** The button with the pictures at the top of the phone shows everything that the whole chat made, as in the window: the pictures as tiles, the PDFs and other files with their size and date, the older versions of an assembly guide folded under the newest. It covers the whole chat, also what lies further back than the chat of the phone shows. A tap shows a picture large, with the others a swipe away, to download or to find in the chat; a PDF opens or downloads.

## [1.19.1](https://github.com/Dennis-Otto/promptline/compare/v1.19.0...v1.19.1) (2026-12-13)

### Fixed

- **Each step of an assembly guide has a picture of its own.** The chat could give every step the same picture to meet the rule of one or more pictures a step. Now a step that shows only pictures of other steps is refused, so each step shows the model as it stands at that step.

## [1.19.0](https://github.com/Dennis-Otto/promptline/compare/v1.18.0...v1.19.0) (2026-12-13)

### Added

- **Which guide is the newest.** Each PDF and file of the chat says when it was made, on its card in the chat, on the phone and in the sheet **Pictures and PDFs**. The sheet shows the PDFs of one name, as an assembly guide that the chat made again, as one row, the newest; **older versions** under it unfolds the others, each with its date, to open or to download. A chat of before takes the time of each file while the file is there.

### Changed

- **Every step of an assembly guide has one or more pictures.** The chat gave pictures to a few steps of a guide only. Now each step takes one or more, side by side, such as 3D pictures of the parts so far, photos or generated pictures; the guide refuses a step without one.
- **3D pictures without the engravings only when you ask for them.** The chat may leave the engravings out of a 3D view only where you ask for it in so many words: Promptline checks your words in the chat, and leaves out the engravings in that picture alone, while your design stays as it is.

### Fixed

- **The engraved pictures stay in the 3D pictures of a guide.** The chat hid the layers of the engraved pictures for clearer views, made the 3D pictures of the guide without them and showed the layers again afterwards. A build or a view in 3D now refuses while layers that the chat hid itself stay hidden; a layer that you hid stays your choice. An assembly guide also takes no 3D picture of a model that lacks parts that the laser cuts, such as the hook glued in the lid, or the picture on the outside of a lid: the chat places them, or leaves out what doesn't belong in the finished piece with why, such as a test cut, and takes the pictures anew.
- **Everything that moves in your piece moves in 3D.** The chat gave the box a hinge for its lid only, so the wheels of the combination lock, the lock discs inside and the slide that frees the hook stood still. Promptline now finds the parts that turn in a round hole or slide in a slot, and a 3D view or an assembly guide waits until each has a joint that moves it all the way: all round for a wheel or a hub, the whole slot for a slide.
- **The 3D model holds every part that the laser cuts.** The chat showed the model and made its guide without the hook glued in the lid, the spacer behind the panel and the grips of the lock, although the check had named them. A 3D view and an assembly guide now wait until each part is placed, a glued part on the part that holds it, or left out with a reason, such as a test cut or a spare.

## [1.18.0](https://github.com/Dennis-Otto/promptline/compare/v1.17.1...v1.18.0) (2026-12-13)

### Added

- **Parts glued on others move with them in 3D.** A hook glued in a lid, a knob on a latch or a wheel fixed on its axle is placed on that part and fixed to it in SolidCraft, so it opens, slides or turns along in the views and in the check of the joints, instead of staying where it was.
- **The 3D check finds missing parts and hidden layers.** After each build in SolidCraft, the check names the parts that the laser cuts but the model leaves out, plate by plate, such as a hook glued into the lid or the axles of a lock, so the chat places them. Parts of a plate named as a test, a sample, a spare or a jig, such as *Schloss-Test*, stay out rightly, and the chat can leave out others on purpose, each with why, which `list_parts` shows. It also names a hidden layer with objects on the plates, as its engravings miss on the model as they would on the wood; the chat no longer hides layers of pictures for the model, so the engraved pictures show in 3D.

### Fixed

- **No false alarms of the 3D check for number wheels.** The digits round a dial, which stand on their heads at the bottom by design, no longer read as a wall turned upside down, and a round part, such as a wheel or a disc, no longer reads as having empty slots at the corners of its box. So the check names only what is really wrong.
- **Joints stay when parts are placed again.** Placing a part in 3D after the joints were set no longer drops all joints, such as the hinge of the lid: a joint stays while its part and its base stay placed.
- **The picture on the outside of a lid shows in 3D.** Where engravings lie on no part of the model, as the picture of a lid engraved on a plate of its own, turned over, the check now names the part whose back they are, by the name of their plate, such as "Deckel außen (gewendet)", and where that back lies on the plate. So the chat gives the lid its back in one step, and the picture shows on top of the lid.
- **The pictures of an assembly guide show each step as it is.** When the chat asked for the 3D pictures of all the steps at once, they were taken in the same SolidCraft window at the same time and mixed: the outline of a step lay beside its parts, earlier parts were missing or drawn see-through, the lid hung opened over the box and the camera stood far away. SolidCraft now builds, shows and reads back one after another, in the order asked, so each step's picture has its own parts, pose and camera.
- **The 3D views show the model of the last build.** Each picture that Promptline took in SolidCraft marked the design changed, though all went back as built. So a new build kept the tab of the one before open, as one the user had changed, and the views and the reading back took that older model: without the hook, the picture on the lid or other parts given since. Now they take the tab of the last build, and a design that was saved is saved again after a picture, so the next build closes its tab.

## [1.17.1](https://github.com/Dennis-Otto/promptline/compare/v1.17.0...v1.17.1) (2026-12-13)

### Changed

- **The icons of Lucide 1.88.** The sheet of the icons and the chat have the icons that Lucide added up to its version 1.88. Its bicycle, which Lucide now draws with a person riding it, stays among the popular icons, and *Fahrrad* finds it first, not the motorbike.

## [1.17.0](https://github.com/Dennis-Otto/promptline/compare/v1.16.0...v1.17.0) (2026-12-13)

### Added

- **A tempo slider under each animation of the chat.** Under a GIF of the 3D model, in the window and on the phone, a slider plays it slower or faster, from ¼× to 4×, at once and without asking the chat, and a button pauses it. Opened large, it plays at the same tempo.
- **The X1's live video full screen and zoomed, on the computer and on the phone.** A button in the corner of the live picture shows it over the whole screen, which Esc or the same button ends, with the sheet still open; on the iPhone, where Safari has no full screen for it, it lies over the whole page instead. The wheel, a pinch on the touchpad or two fingers on the phone zoom it up to 8 times about the pointer or the fingers, a drag or one finger moves it, a double click or tap zooms in 2.5 times or fits it again, and the buttons and the keys + − 0 do the same in the sheet. While it is zoomed or full screen, the sheet draws the picture at the camera's own size, up to 1920 × 1080, so a zoom shows the camera's detail. The zoom stays on going to full screen and back, and fits again for the other camera.
- **The names over the plates choose and name them.** A click on the name of a plate over the canvas makes it the active plate, which *Open in xTool Studio* opens, while the view stays where it is; a double click names it there, as in the bar of the plates.
- **Changes in SolidCraft back into the plates.** Change the model in SolidCraft, such as a size or a new hole, or add a part, and ask the chat to take it over: it says which parts changed, which are gone and which are new, and after you agree it puts the new outlines on the plates, where the old ones were, with their engravings as they are, and new parts on a new plate. One undo takes it back.
- **The plates in 3D.** The chat builds the parts of a design as the piece that they make, in SolidCraft's window as you watch: each part exactly as the laser cuts it, as thick as the material, with its engravings as pictures on its faces, its back too where another plate holds it turned over. *Build in SolidCraft (3D)* of the menu does the same. The model is saved beside the project.
- **The 3D model checked against the plates.** After each build Promptline compares the model with the plates and says what differs: a part missing or not as placed, a picture turned, stretched or on the wrong face, an engraving on no part, an engraved side facing the wrong way, a text or a picture on a wall lying sideways or upside down, fingers that don't fill their slots, a part below the floor or touching nothing, parts running into each other. The chat mends them before it shows you the model.
- **Each step of an assembly guide from the right angle.** `show_3d` takes the parts that a step adds as `focus`, and the camera aims at them by itself, as a guide to assembling furniture shows them: from the corner where they show best, close to them with what lies round them, and through the walls that hide them, which show see-through, such as for a lock inside the closed box. A blue outline marks what the step adds.
- **Assembly guides with 3D pictures.** An assembly guide can show each step as the 3D model with the parts put together so far.
- **Hinges and slides.** The chat sets which parts move, about which axis and how far, such as a lid on its hinge, and the build makes them in SolidCraft. Each joint is turned from its closed to its open end, and one that runs into another part on its way shows as a problem, with the part that it hits.
- **3D pictures and animations in the chat.** Ask the chat "how does it look assembled", "with the lid opened as far as it goes" or "show me the lock opening and then the lid", and it shows a picture or a GIF of the model, in the window and on the phone, with every engraving: from a corner or a side, once round the model, apart, or the parts coming one after another. Ask for it slower or faster and it shows it again at that pace. A click opens one large, to download.

### Changed

- **The photo of the bed follows the plate that you choose.** Choosing another plate lays the photo of the X1, or the scan of the C1, under it at once, with the material found on it, as the live video already did, so the background lies where you work. Undo takes it back.
- **The files for xTool Studio and SolidCraft beside the project.** *Open in xTool Studio* saves its file in the folder of the project, named as the project and its plate, instead of a temporary folder, and the 3D model of SolidCraft goes there too. A project without a file asks first where to save it. A file there that xTool Studio or you changed is never overwritten: the new one takes a number after its name.
- **A photo from the chat measures the height of the material by itself.** When you ask the chat for a new photo of the bed, the X1 also measures the height with its red dot, after the same yes as before the head moves, and lays the photo straight at it: at the middle of your design on the plate shown, where it lies on the material, else at the middle of the largest piece. *Photo with Height* in the sheet of the laser measures at the same place now, no longer at the point deepest inside the piece.
- **Plates lie in rows of three, each with its whole name.** The plates of a drawing no longer lie all in one long row: the fourth begins a new row under the first, with more space between them, so that many plates still show large on the canvas and on the phone. The name over each plate shows whole, in a second line where it is long. A project from before opens with its plates moved into rows, each part with its plate; older versions of Promptline don't open a project saved now.

## [1.16.0](https://github.com/Dennis-Otto/promptline/compare/v1.15.0...v1.16.0) (2026-12-12)

### Added

- **The O1's board under the drawing.** The O1 is in the sheet *xTool devices* beside the X1 and the C1. *Fetch scan from xTool Studio* takes the last scan of its board that xTool Studio keeps: the artboard becomes that board, the scan lies under the drawing and the material on it is found, so that the chat places prints on it; `fetch_o1_scan` does the same in the chat. Paired by its button, the O1 says which board lies in it. Promptline only reads: it starts no scan, moves nothing and prints nothing.
- **The xTool O1 Omni Printer.** The O1 is back as a machine, on its large board (330 × 420 mm) and its small board (330 × 122 mm): a new drawing for it starts with a layer to print, and *Open in xTool Studio* opens it in xTool Studio's UV print on that board, white under the colour as xTool's own projects of the O1 do. What cuts or scores stays out of its job, and projects of the O1 open on their board.
- **Printing round a cup on the O1.** *O1 · Rotary* in the inspector of the artboard, or `set_cup` in the chat, makes the artboard the surface of a cup unrolled, as xTool Studio lays it out: its diameter at the top and at the bottom, the degrees that its handle takes, and the length of the print. A cup that tapers says how much narrower it prints at its narrow end, and opens in xTool Studio with its image correction on.

## [1.15.0](https://github.com/Dennis-Otto/promptline/compare/v1.14.0...v1.15.0) (2026-12-12)

### Added

- **A double click opens a project.** The installers of Windows, macOS and Linux tell the system that Promptline opens files `.promptline`, so a double click on one starts Promptline with it, as with any other app. Where Promptline runs already, the project opens in a tab of its own and the window comes to the front, instead of a second Promptline.

### Fixed

- **Files go with a message written in between.** A message sent while the agent works takes the files of the field along, as any message does; before, only its words went and the files waited for the next message. A message of files alone goes too. Claude Code sees the pictures, PDFs and texts with the message, and Codex gets the pictures as it goes on.

## [1.14.0](https://github.com/Dennis-Otto/promptline/compare/v1.13.0...v1.14.0) (2026-12-10)

### Changed

- **The photo of the bed under any plate.** A photo of the X1, a detail photo, a measurement of the red dot and a scan of the C1 lie under the plate that the window shows, not always under the first, so a drawing of several plates goes to the laser in any order. The material that the camera found goes with the photo: the check of what lies off the material, nesting into it, its pieces and holders, *Place on material* and *Open in xTool Studio* go by that plate. Where the photo lies under another plate, the sheet of the laser says so, and a button lays it under the plate shown; the chat's `set_bed_photo` does too.

### Fixed

- **Escape in a picture of the chat's sheet after a download.** Escape went back to all the pictures only while the focus stayed in the sheet; after *Download* it could close the whole sheet. It goes back now, and the arrow keys go on after a download.

## [1.13.0](https://github.com/Dennis-Otto/promptline/compare/v1.12.0...v1.13.0) (2026-12-10)

### Added

- **Laser modules of the X1.** The settings choose the module that cuts, that scores and that engraves, such as the diode of 20 W for engraving and the CO2 of 55 W for cutting, and the chat does too. The drawing takes a module at once, with its material's values for it where Promptline knows them, and each layer may choose its own in the layers panel. *Open in xTool Studio* runs each object on its module.
- **The values of each module.** Each layer on the X1 shows what xTool Studio shows for its process on its module: lines per cm and the beam of the galvo for areas and text, and dot duration and DPI for pictures on the diode, fiber, UV and MOPA. They go to xTool Studio and come back from it.
- **Objects that no laser runs stay out of the job.** An object or a layer of no process goes to xTool Studio switched off for processing, as its own switch does.

## [1.12.0](https://github.com/Dennis-Otto/promptline/compare/v1.11.0...v1.12.0) (2026-12-10)

### Added

- **Names for the plates.** A double click on a plate in the bar of the plates gives it a name besides its number, such as *Oak* or *for Anna*; an empty name takes it away. The bar, the tag over the plate, the sheet *xTool devices* and the phone say *Plate 2 · Oak*, and the files for xTool Studio end with the name. The agent names plates too, when you ask it or where they differ in what they are for.
- **The phone numbers the plates.** Over each plate of a drawing of several, the canvas of the phone says which plate it is, and its name, as the window does.
- **A sketch on any plate.** Of a drawing of several plates, the pad of the sketch has a list of the plates by their numbers and names, in the window and on the phone, and shows the one chosen behind the strokes, which stay where they are. The phone starts with the plate in the middle of its canvas, no longer always the first, and the agent learns which plate the sketch shows.

## [1.11.0](https://github.com/Dennis-Otto/promptline/compare/v1.10.0...v1.11.0) (2026-12-10)

### Added

- **Search the chat.** A field over the chat, or Ctrl+F (Cmd+F on macOS) from anywhere in the window, finds words in the messages, answers and thoughts. Each place is marked, from the newest, and the field says which of how many it is; Enter, Shift+Enter and the arrows jump from one to the next, and Escape ends the search.
- **The pictures and PDFs of the chat in one sheet.** *Pictures and PDFs* beside the search shows everything that the chat made, the newest first: a picture large on a click, with the others a step away, to download or to show in the chat where it stands; a PDF opens on a click; each downloads from its tile. No more scrolling through a long chat for a picture.
- **PDFs on the phone.** A guide or another file that the agent made shows on the phone as a card, as in the window: **Open** shows a PDF, **Download** saves it, from the app on the home screen too.
- **An arrow back to the newest message.** Scrolled further up in the chat, in the window or on the phone, an arrow down shows over the end of the chat, and a click jumps back to the newest message.

### Changed

- **Nesting onto several plates fills each plate with the most material.** Each plate takes as much of the parts by area as it can, from all the parts still to lay, whichever plate they lay on before: the large parts fill the first plates, and the small ones that they leave fill the gaps beside the large parts of the next, rather than gathering on the first. The last plate keeps a larger rest for the next job. Kept to one plate, nesting still lays as many parts as fit.
- **Plates that the nesting emptied go.** Where the parts all fit onto fewer plates, the plates at the end that the nesting emptied go with them, and the button says so; plates that were empty before stay.

### Fixed

- **The nest button keeps what the nesting said.** What didn't fit, or onto how many plates the parts went, stays on the button of the inspector as the drawing changes, until the selection changes or a nesting starts again. It went as the inspector drew anew after the nesting.
- **The phone shows messages written while the agent works.** A message sent while the agent works, from the phone or the window, shows in the chat of the phone at once, dashed and marked to be read at the next step, as over the field of the window. Once the agent reads it, it stays in the chat as written while the agent worked. The phone showed it only once the agent read it before, which a long step, such as a nesting or a picture, put off for minutes, and a turn stopped before never showed.
- **A message that the agent read no longer comes back into the field.** Where a turn ended just as the agent read a message written meanwhile, the window put it back into the field, as if unread, to be sent twice. The app now tells the window which messages the agent never read.

## [1.10.0](https://github.com/Dennis-Otto/promptline/compare/v1.9.0...v1.10.0) (2026-12-10)

### Added

- **Assembly guides as a PDF from the chat.** Ask for assembly instructions, and the agent makes them with the new tool `make_assembly_guide`: a cover with a picture, how long it takes and how hard it is; a page of what you need, with the tools to tick off and every part with its letter, outline, count and size in mm; then the numbered steps, each one plain action with its parts, pictures, tips and cautions. The chat shows the PDF on a card to **Download** or **Open**.
- **Pictures of the chat download.** **Download** saves a picture of the slideshow, or a picture chosen, where you choose.

### Changed

- **Lines on the canvas are as strong as on the phone.** No line of the drawing shows thinner than 1.5 pixels of the screen, so a cut of 0.1 mm stays a clear line at any zoom, as the phone shows it. A wider line keeps its width, and the view made of its material keeps the width of the burn.

## [1.9.0](https://github.com/Dennis-Otto/promptline/compare/v1.8.1...v1.9.0) (2026-12-09)

### Added

- **The agent reads SVG files, to build on them.** The new tool `read_svg` shows what an SVG file from the chat holds: its size in mm, the box of what it draws, its elements, colours, groups and texts, and all of its markup in parts, where the Read tool of Claude Code cut long lines of path data. So the agent can change a design or improve it, not only place it. `import_svg` keeps the size that each file gives with `own_size`, such as the parts of a box drawn to measure.

### Changed

- **Up to 50 files go with a message.** Each file has at most 20 MB, and all of them at most 200 MB together. Files that can't go are named in one line of the chat, with why, instead of a line for each.
- **Motifs of others are your decision.** For a character of a game or a film, a logo or a brand, the agent says once that it suits private use only, then draws, traces or generates it as asked, instead of refusing. Where OpenAI's picture model refuses such a motif by its own rules, the chat says so in plain words and offers what works without it: a picture of the motif that you send, traced into lines.

### Fixed

- **The certificate for Safari is always made.** About one start in 256 failed to make the certificate of the HTTPS bridge for the phone, as its random serial number was not always written as OpenSSL reads it.
- **Open in Safari opens Safari.** On the iPhone, the button in the app on the home screen said *Safari cannot open the page, because the address is invalid*: iOS opens Safari from an app only for an address with HTTPS. Promptline now also listens with HTTPS on the port after its own, with a certificate that it makes itself, and sends Safari on to the page from there. The first time, Safari warns about that certificate: tap *Show Details*, then *visit this website*. Where there is no HTTPS port, the button offers the link to copy at once.
- **No dark seam at the top of the app on the home screen.** On iOS 26, the space under the status bar takes the colour of the page behind it, no longer the one that Promptline names for it. That colour was black in the dark, so the bar met it in a dark band. The page behind the bar now has the bar's colour, and the chat, the canvas and the live video keep their own.
- **Many plates scroll, and the check keeps its shield.** With many plates the status bar squeezed its other buttons: the shield of *Check for the Machine* shrank to nothing, and the plates were cut off without a way to reach them. Now only the plates give way. They scroll by the mouse wheel or the arrows at the ends of their bar, which fade where more plates lie. The arrow keys show the plate before or after, and the button that adds a plate stays in sight. In a small window beside the sidebar, the place of the pointer gives way, then the zoom and the measure where needed, and each plate shows only its name, so a whole plate always shows and each one can be chosen.

## [1.8.1](https://github.com/Dennis-Otto/promptline/compare/v1.8.0...v1.8.1) (2026-12-09)

### Fixed

- **A photo of grainy material goes under the drawing.** On cork, coarse wood and other material with a grain, the camera took each dark speck for a hole of the piece, hundreds of them, and the zone where objects belong kept 3 mm from each; past 500, Promptline refused the photo with *The bed is wrong*. Specks smaller than 2 mm² are now the material's own, a burn that small too, since the camera can't tell it from a dark speck of cork; burns and holes from 2 mm² up stay. And a photo never has more outlines than the bed keeps: the largest pieces and holes first.
- **Promptline's own errors are its own.** An error of Promptline while it talked to the X1 or the C1 read *The X1 refused*; it now reads *Promptline couldn't finish this*, and *refused* stays for what the device itself refused.
- **The close camera isn't stretched on the iPhone any more.** In the tab *Live* on the iPhone, after a switch from *Overview* to *Close-up*, the upright picture of the close camera was stretched to the shape of the far camera's, 9:16 instead of 3:4. Safari keeps the size of the pictures from before a switch, so the phone now starts the close camera's own video anew at a switch, without the far camera's before it. Not yet tested on an iPhone.

## [1.8.0](https://github.com/Dennis-Otto/promptline/compare/v1.7.0...v1.8.0) (2026-12-09)

### Added

- **From the iPhone's home screen to Safari in one tap.** The app on the home screen has no picture in picture, so its tab *Live* offers *Open in Safari*: Safari opens on the live video, paired by itself, and *Picture in Picture* there keeps it playing over the home screen. The link holds once, for 2 minutes, and only a paired phone gets one; Safari shows up in the list of phones as *iPhone · Safari*, once for each phone, and a Safari that is paired already pairs nothing new. Where iOS doesn't open Safari, the app offers the link to copy, and a link used or run out says so. Not yet tested on an iPhone.

### Fixed

- **The close camera fits a small phone.** On a phone of 375 × 667 points, the upright picture of the close camera was cut off at the top and bottom of the tab *Live*; it now fits, with black at its sides. In the dark appearance, the edge of the picture shows.

## [1.7.0](https://github.com/Dennis-Otto/promptline/compare/v1.6.0...v1.7.0) (2026-12-09)

### Added

- **The X1's live video on the phone.** The tab *Live* of Promptline Lite shows what a camera of the X1 films, *Overview* or *Close-up*, the close camera upright, with *LIVE* and the pictures a second. *Picture in Picture* keeps it playing in a small window over the home screen and other apps, in Safari on the iPhone and in Chrome on Android; the page says where the browser can't, such as the app on the iPhone's home screen. Promptline stays the only client of the X1 and passes the video on as it comes, made once for every phone, so three phones watch at about the cost of one; the camera is the same everywhere, and a switch on one phone shows *Camera switched* on the others. The video runs while a window or a phone watches, picture in picture included, for at most 30 minutes there; a browser without the video gets still pictures, about ten a second. `live_view` with `phone` opens it from the chat. Not yet tested on an X1 or on a real phone.

## [1.6.0](https://github.com/Dennis-Otto/promptline/compare/v1.5.0...v1.6.0) (2026-12-09)

### Added

- **Every piece on the bed photo.** A photo of the X1's bed finds each piece of material by itself, two coasters as two even where they touch, coarse slate as well as smooth plywood, and never the frame of the bed or an edge of the honeycomb. Each reaches out to its edge, dark slate too, instead of up to 3 mm inside it, and the photo is read three times as fast. The series and the nesting onto the pieces found take them all, numbered as a reader goes.
- **Clamps kept free in one click.** White clamps, weights and magnets at the edge of a piece or on it are found as holders, outlined in orange: *Keep holders free* in the sheet of the X1 or in the menu of a right click puts an area kept free on each, turned with it, which the check and the nesting keep the parts off; one undo takes them back. In the chat, `capture_bed` and `read_bed` list every piece and holder, and `reserve_area` with `holders` keeps them free.
- **Outline as Path.** A right click on a piece of the bed photo draws its edge as a path, holes and all, to cut a coaster's shape again or to lay a design within it; *All Outlines as Paths* draws every piece, and `outline_pieces` does it from the chat.
- **The X1's live video under the drawing.** The video button of the canvas lays what a camera of the X1 films under the design, made straight where the bed photo would lie, and it moves and zooms with the view; *Overview* and *Close-up* switch the camera, a bar says *LIVE* with the pictures a second, and one click stops it. The sheet of the X1 has *Live video* too, a small picture with a still of the other camera to switch to. It runs only while a window shows it, pauses for a photo, and stops after 10 minutes without a click. Where Home Assistant or xTool Studio shows the video, Promptline says so and takes nothing over until *Try again*; `live_view` switches it from the chat. Not yet tested on an X1.
- **Space to pan.** Hold Space over the canvas and drag to move the view, whatever tool is chosen; the pointer grabs meanwhile, and nothing of the drawing moves. The shortcuts sheet lists it.
- **A double click edits a text.** A double click on a text, or a click of the text tool on it, gives its words to type over, rather than writing a new text on top.
- **Find any command.** Ctrl+K, ⌘K on a Mac, or the magnifier in the title bar finds every command that runs on the selection, from the menus, the +, the inspector and the context menu, by its name in English or German or another word for it, such as QR, Stamp, depth map or nest; the ones used last come first, and Enter runs it. What names no command still goes to the chat.
- **A search in the + menu.** A field at the top of the + finds a part as you type, in either language, and Enter adds the one that fits best.

### Changed

- **Smooth zoom, pan and moves in large drawings.** With thousands of paths on the canvas, zooming with Ctrl and the wheel or a pinch, panning with the wheel or the middle button, and the glide of *Zoom to Fit* follow the pointer at the full rate of the screen: the canvas shows the picture of its last drawing, scaled and moved, and draws it sharp again a moment after the view rests. Dragging, scaling or turning a few objects draws only those over the picture of the rest, and a drag of all of them follows the pointer too, where it took seconds a step before. Select All and the arrow keys show their result on the canvas within a tenth of a second; the inspector follows a few times a second while a large selection is dragged.
- **Undo and redo at once, however large the drawing.** Undo and redo take a time in the size of the step, not of the drawing: undoing 3000 paths added at once shows within a few hundredths of a second, where it took more than a second before. A step that adds thousands of paths at once, as a paste, an import or an agent's drawing, is ready in about half the time, moving all of them and undoing that no longer takes seconds, and large files open faster.
- **Back to a large tab at once.** Going back to a tab with thousands of objects shows its drawing at once, as you left it, and draws it anew a moment later, where it took one to two seconds. The window gets from the app only what each step changed, so it keeps all it worked out about the other objects.
- **Less to load as Promptline starts.** The sheets that you open rarely, such as codes, stamp, inlay, material and kerf tests, series, the comparison of looks, the box and the other generators, and the reader of fonts and the solver of constraints load the first time they are needed, so the window starts with a quarter less to read.
- **One material picker everywhere.** The layers panel, the sheet of the xTool devices, the material test, the kerf test, the inlay and the stamp all choose a material from the same menu: your own materials first, then Promptline's, each in its group, and *Edit Materials…* last, which opens the library over the sheet. A label says the thickness once, such as *Slate · 5 mm* beside *Birch plywood 3 mm*. The stamp now takes any material, the rubber to start with, and the chat's `list_materials` gives the same label.
- **The device sheet sets the drawing's material.** Choosing a material in the sheet of the xTool devices makes it the drawing's, with the values of its layers and the thickness, as one step that undo takes back; the layers panel and the sheet always show the same material. A material that no layer has values for is the drawing's all the same, in the window and with `set_material` in the chat.
- **A calmer device sheet.** The X1's actions stand as a short list of buttons, in the order you use them: photo, photo with height, onto the material, measure height, detail photo and alignment, and the C1's as *Fetch last scan*, *Cut around print* and *Find free area*. Each has a short tooltip and a small *?* that opens its explanation below it, and what hasn't run on a real X1 yet carries a small, quiet *Experimental* tag instead of a paragraph.
- **A calmer inspector.** It shows the few buttons that the selection needs most; *More…* holds the rest, under *Make*, *Arrange*, *Shape*, *Picture* and *Laser*, and stays open or closed as you left it. Nothing went away: a picture chooses how it is engraved in one pop-up button, and several objects can be grouped or ungrouped right there.
- **The + menu in clear groups.** *Shapes*, *Codes & text*, *Construction*, *Cards & paper*, *Tests* and *Insert*, each name in one line, the whole menu without scrolling.

### Fixed

- **A crosshair you can see.** The rectangle, ellipse, pen and measure tools, cropping and the pad of a sketch show a crosshair of Promptline's own, dark with a white halo and a small gap at its middle, which stays visible on the white artboard and on dark photos alike; the text tool shows an I-beam drawn the same way.
- **The pointer of the sketch pad shows the pen.** Over the pad the pen shows a dot of its colour as wide as it draws, the eraser a ring as large as it erases, and the lines and shapes the crosshair; it follows each colour and width chosen, in the window and on the phone.
- **The text tool keeps what you type.** Escape and a click elsewhere keep the words, as Enter does and as in xTool Studio; a text emptied before leaving goes again and leaves no step. The text and its words are one step for undo. Letters typed right after the click, before its field shows in a large drawing, are kept too.
- **A typed value goes to the right object.** A width or another value typed for one object, then a click on another, changed the other one; it now goes to the object it was typed for.
- **Undo and redo by key, every time.** Ctrl+Z and Ctrl+Shift+Z (⌘Z and ⇧⌘Z on a Mac) now undo the drawing when a checkbox, a slider, a list or a button had the focus last. A drag with Space held, which some users take for panning, moved an object before and so made an extra step that a second undo took back; it pans now.

## [1.5.0](https://github.com/Dennis-Otto/promptline/compare/v1.4.0...v1.5.0) (2026-12-09)

### Added

- **Inlays.** Select one or more shapes and choose *Make Inlay…* in the context menu, or *Inlay…* in the inspector: each shape becomes a pocket in the base plate and an insert of a second material that fills it. The kerf of each material comes from the library and is made up for in the outlines themselves, so pocket and insert both come out at the size of the shape; a slider sets the fit from tight to loose. Where a shape has a point too sharp for the laser's beam, the sheet says so and rounds it by the beam's radius, so the insert goes in. Small engraved numbers beside each pocket and on its insert tell which goes where. The canvas previews it all while the sheet is open; *Make Inlay* nests the inserts live onto a plate of their own and makes everything one step that undo takes back. The chat does the same with `make_inlay`.
- **Your own materials, presets and example photos.** *Materials…* in the File menu, and *Edit Materials…* in the material menu of the layers panel, open the library: add a material of your own, change one of Promptline's or delete it, and *Restore Defaults* brings Promptline's back. With a material chosen, each layer has a menu of presets of its process, such as *Dark* and *Light*: *Save as Preset…* keeps the layer's power, speed and passes under a name, and choosing one sets them as one step that undo takes back. Example photos from the bed photo or a picture file teach the recognition of the bed your material, which it then suggests before one of Promptline's that looks alike. A project names its material, so it opens on another computer with its values. The chat does the same with `list_materials`, `add_material`, `update_material`, `remove_material`, `restore_materials`, `save_preset`, `apply_preset`, `rename_preset` and `add_material_sample`.

- **Material tests that become presets, and a kerf test.** *Material Test…* in the + menu lays out a grid of powers and speeds around the values of your material to engrave, score or cut, each cell on a layer of its own with its values, labelled, which xTool Studio and the SVG keep. After lasering, click the best cell and choose *Save as Preset…*: its values become a preset of the material, such as *Dark*. *Kerf Test…* lays out a comb of slots and a tab: the slot that holds the tab tight tells the kerf, which a click in the inspector keeps for the material. The chat does the same with `make_material_test`, `make_kerf_test` and `save_preset` with a cell.
- **The chat measures, scales, and names groups.** The chat measures what is drawn without adding anything: the size of objects, groups and layers by their outlines, the outer diameter of a round part such as a bauble without its hanger, how far apart two parts are, and the largest free rectangle of a plate, and dimension lines tell it the numbers that they show. It scales any object, a group or a layer by a factor, to a width or a height, or to the diameter of its round part, about its middle, a corner or a point, each part on its own if you like, and mirrors and turns them, in one step; it sizes and places a path, a circle or a text as it does a rectangle. It places SVG files and vectorizes pictures at the width, the height or the outer diameter you ask for, rather than by the longer side with the hanger. It changes all objects of a group or a layer at once, such as the stroke of every part on the cut layer, in one step that one undo takes back. With two parts selected, the inspector shows how far apart they are, and with a round part selected, such as a bauble with its hanger, its diameter Ø, which you can type to scale it about its middle. The chat names a group, such as one that an imported SVG or a vectorized picture became, wherever it names objects: it removes, aligns, repeats, moves, nests by count, dimensions and previews the group with all its objects, and a group that loses its last object goes with it. Where a name is unknown, the chat learns at once which groups, layers and objects there are.

- **The agent looks closer.** The agent sees a region of the design at full resolution, only some objects or groups, the outlines in the colours of their processes, or the design over the photo of the bed, so that a gap of 1 mm shows before it calls a design done.

- **Checkpoints.** Keep a checkpoint in the history panel, and a click on it brings the drawing back as it was, as one step that undo takes back, however much happened since. The chat keeps them too, before a risky change, and goes back to one at once instead of undoing step after step. Checkpoints stay with each open document while Promptline runs.

- **Remove a layer from the chat.** The chat can remove a layer, with its objects or after moving them onto another layer, as the bin and Merge Down of the layers panel do.

- **The agent checks before it says done, and makes a design for other names.** The agent looks at each place up close before it calls a design done, keeps clamps free, decides where you tell it *selber*, and makes the same design anew for other names, one as a sample first.
- **The check shows where.** The check now finds parts that lie on each other or nearer than 1 mm to cut apart, across all layers. Each finding has its places: a click selects its parts and zooms there with a red ring, and the next click goes to its next place. A finding that a file or a template brought is marked *In der Vorlage*, and the tick *Passt so* leaves a finding as it is, so that it doesn't come back until it changes; *Wieder zeigen* brings them back.
- **QR codes, DataMatrix and barcodes.** QR Code … and Barcode … in the + menu open a sheet with a live preview: a QR code of a text or a web address, a Wi-Fi network or a contact card, a DataMatrix, a Code 128 or an EAN-13 with its digits beneath, in a size in mm, with its quiet zone, its correction, and inverted for slate or anodised aluminium. Each is one clean filled path whose dark modules are merged into few closed outlines, so the laser leaves no seams; a double click opens the sheet again, and the chat makes and changes codes with `add_code`.

- **Rubber stamps.** As Stamp … in the context menu turns the selected design into a rubber stamp in one step: the design mirrored so that it prints the right way round, raised inside a frame at a margin whose rest is engraved away, and the frame cut, with a small notch at the top that shows which way the handle goes. The canvas shows the stamp while you set the margin, the drawing takes Stamp rubber with starting laser values, which the library gets where it has no rubber, and the chat makes stamps with `make_stamp`.
- **Depth maps for relief engraving.** *Make Depth Map* in the inspector or the context menu of a picture, or `make_depth_map` in the chat, makes a picture in grey of how near each point is, near white and far black, right above the picture and as large, ready to engrave in grey. Depth Anything V2 Small makes it here on the computer in a few seconds; Promptline downloads the model once, 27 MB, at the first depth map, and the bar above the canvas shows how far it came. Not happy with it? *Remake with Picture Model* has the picture model of the chat draw it instead, in its place.
- **Fill holes and remove parts of a path.** A right click on a path or a text with holes offers to fill them all, or only the hole under the pointer, so that an outlined star or a ring becomes solid; a right click on one part of a path of several removes that part alone, such as a speck that tracing left. The chat does the same with `fill_holes` and `remove_subpaths`, all at once, at points or below an area, and says why where nothing changes. Break apart can make each hole a path of its own too.

- **Clean Up Paths.** One command in the context menu of paths, or `normalize_paths` in the chat, turns the parts of paths so that their holes stay open, joins open parts whose ends meet, and takes away lines that lie on others, an outline drawn twice or a line along another, so that the laser runs along each line once; right after it, it checks that no such line is left.

- **Smooth Paths.** One command in the context menu of paths, or `smooth_path` in the chat, makes the steps of pixels and jagged lines smooth curves, true arcs and circles within a tolerance in mm, keeping corners, small parts and patterns such as teeth as they are.
- **Photo engraving preview.** Brightness, contrast, gamma and sharpen of an engraved picture are sliders in the inspector that show it live on the canvas and stay on the picture, with Reset; Compare shows the picture in every raster method side by side, now with a halftone of round dots too, as it engraves on the material at the lines of the machine, whole, at its actual size or zoomed, and a click takes one; in the chat, `compare_engraving` shows the same previews for you to pick.

- **Remove Background.** A button in the inspector of a picture and a command in its context menu, or `remove_background` in the chat, make a plain background clear at once, here on the computer and without the picture model: white, near-uniform or the colour of its edge, from the edges inwards, so that the inside of a letter stays.
- **A faster chat: many changes in one round.** The chat puts many small changes into one call, such as twenty names, ten moves and an align, rather than one round of the model each, which made you wait most. The canvas shows each change as it happens, the chat shows the call as one row with what it does, and the history keeps all of it as one step, which one undo takes back. Where one change fails, the others are taken back too, so nothing stays half done. Shapes, texts, icons and groups that the chat adds also tell it where they lie, so it places the next one without measuring first.

- **Quick answers to a click.** A click on an answer that the agent offered, such as *Öffne es in xTool Studio*, goes to the fastest model when it only goes on with what is there and the chat runs a model that you chose, and to Codex at low effort, so that the chat answers sooner.

- **A chat that hangs says so.** Where the agent says nothing for a minute, the chat shows *Keine Antwort seit 60 s* with *Erneut versuchen* and *Abbrechen*. Trying again goes on from what the agent had already done to the drawing.
- **Series of names.** Select a design with a name on it, such as a Christmas bauble, choose *Series of Names…* in the inspector or the menu of a right click, and paste a list of names or load a CSV whose columns fill several texts: before anything is made, the sheet names the names that shrink a lot and those with letters that the font lacks. Each name then gets a copy of its own, a group named after it, the name in the font and the middle of the original, smaller where it is longer so that it never runs over the original's width or a shape of the design that you choose, on its curve where the text bends; the copies appear one after the other and are nested onto the plates, live, all of it one step that undo takes back. The chat does the same with `personalize_design`.
- **Choose one picture and go on.** The new pictures of the chat now ask *4 drafts – choose one*, number their thumbnails, go through with the arrow keys, and have one clear button, **Use This One**. A click sends your choice at once, and the agent goes on with that picture, placing, vectorizing or engraving it as you asked, without asking again; the other drafts fold away and **Show All** brings them back. The phone chooses the same way, with **Use This One** under the picture shown whole. The agent now sees new pictures itself, small, and leaves the choice to you unless you tell it to pick.

- **Sketch for the chat.** Sketch beside the paperclip opens a pad with a pen, lines, rectangles, ellipses, an eraser, undo and four colours, over the view of the canvas, faint, or on blank paper; Add to Chat sends it with your message, and the agent reads it as a rough sketch, knows where on the artboard it lies in mm and draws what it means cleanly rather than tracing it. On the phone the pencil beside the camera does the same with a finger.
- **Smarter nesting.** *Nest* and the chat's `nest_objects` lay the parts much tighter: with *Turn parts* they turn by the degree, so a rectangle drawn askew lies flat, L and T shapes lock into each other, and small parts go into the holes that the laser cuts out of a large one, with the gap kept. Of the layouts that leave out the fewest parts on the fewest plates, nesting keeps the one with the largest free rectangle, so that the rest of the sheet stays as large as it can for the next job. The same parts always give the same layout. Helpers and reserved areas on the plate stay free. The window and the phone show each layout as it is tried, with *12 of 40 ways · best rest 38 %*; Escape, or the × in that bar, ends it and nothing moves. The chat learns where each part went, its turn, and the largest rest, and can name a group to move it as one.

- **Areas kept free.** *Fläche freihalten* in the helpers of the inspector makes a shape an area that is never lasered, such as where a clamp holds the material. The canvas shows it in light purple, the check finds every part on it or too near it, and nesting lays no part there. The chat keeps areas free as well.

### Changed

- **The chat's `add_test_grid` is now `make_material_test`**, which takes ranges of power and speed, each from and to in steps, instead of lists of values.
- **The chat's `add_qr_code` is now `add_code`**, which makes every kind of code and changes one that is there.
- **The chat reads large drawings in less time and context.** A drawing of 150 objects or more, such as a traced picture or an SVG import, now comes to the agent as its layers and groups with counts and boxes, and the agent lists the objects it needs a page at a time, with only the properties it asks for. A picture never comes with its pixels any more, which made a single answer several megabytes large: a traced drawing of 600 paths with a photo went from 4.7 million characters to 2,300 for the summary.

### Fixed

- **No empty layers left behind by the chat.** A layer that the chat made, such as that of a picture it placed and then vectorized, goes with the step that empties it, which undo brings back; the layers you made stay.

- **The agent hears only what it got wrong.** After a turn, the agent hears only the new findings that it made, each with its place, never one that a template brought or that you left as it is, so that it no longer changes geometry that is meant so.
- **The box Hilfsobjekt works again.** A click on *Hilfsobjekt* in the inspector makes the selected objects helpers again, and back, as it did before the inspector became simpler.

- **The time of the job counts the lines per mm.** A picture engraved at 13 instead of 10 lines per mm now takes 30 % longer in the inspector, the plates and the chat, as it does on the laser; a picture without lines of its own and a filled engraving take those of the machine, also of a machine of the user's own.
- **Holes stay holes when shapes combine.** Subtract made the hole of a ring, but the canvas, the preview and the export filled it again, and a union of a shape with holes, such as a name with its letters cut out, lost its openings. Unite, subtract, intersect, exclude, contours and outlined strokes now keep every hole open. Many shapes combine about twice to five times faster, and the window has a minute rather than ten seconds before the chat hears that it didn't answer. Where nothing would change, the chat learns why: the shapes don't overlap, a line has no area, a picture or a text has no outline, or a contour inside leaves nothing of shapes that thin.

- **Drawings that fill by even and odd keep their holes.** An SVG whose fill rule is even/odd, in an attribute, a style or a class, as many programs write it, no longer comes in as black balls: the holes stay open on the canvas, in the SVG and in the project for xTool Studio, every inner outline stays a line to cut, and on a layer that cuts or scores the drawing comes in as lines without a fill. A project of xTool Studio that fills by even and odd keeps its holes as well.

- **Traces of small pictures without steps.** A picture of few pixels is traced, and vectorized, at its own pixels made up to four times larger instead of as blocks, so that a circle comes out as a true circle and curves without the steps of the pixels; where steps are left, the chat hears of them.

- **Sizes of curved shapes.** Dimension lines measure a curved shape, such as a heart or a bauble, by its outline, as the laser cuts it, and no longer by the handles of its curves, which made them longer than the shape; an SVG file placed at a size measures that size, and lies where it was placed. Where the chat sets the width or the height of a path, a circle or a text, it scales it, where it failed before.
- **No more "Not responding" while the chat works.** Windows no longer marks Promptline as frozen with a large project: the copy kept for after a crash, saving and opening a project with its pictures, the check of the design, the price and the time of the job now run beside the window, which keeps answering. Finding the app of Codex no longer holds up the window for seconds at the start, at each message to Codex and at each picture it makes. The drawing still changes on the canvas with each step of the agent, as it happens.

- **No more "not responding" while nesting.** Nesting runs beside the app now, so Windows no longer marks Promptline as frozen while the chat or the *Nest* button lays many parts; the window, the chat and the phone stay responsive, and a nesting of 30 parts that turn takes 5 to 10 seconds instead of about a minute. *Turn parts* stays ticked after a nesting and after Escape, for the next try.

- **Switching projects is quick.** A click on another tab shows it chosen at once, and its drawing a moment later in its own place, also for a large project with pictures and a long chat, which took seconds before. The chat of the tab follows right after the drawing.
- **Pictures in the chat of the phone.** Promptline Lite now shows the pictures that the chat of the window shows: the new pictures that the agent made, numbered, the photos and pictures sent with a message, and a picture kept in the chat, where it said only "A picture was sent" or nothing at all. They come small, so the chat stays quick, and a tap shows one whole, with the others a swipe away. A project opened again shows its new pictures of before too, as a small preview.

## [1.4.0](https://github.com/Dennis-Otto/promptline/compare/v1.3.1...v1.4.0) (2026-12-07)

### Added

- **Several plates.** Where the parts don't fit onto one sheet, nesting lays the rest onto further plates beside the artboard, each clear of what lies there already. The bar of the plates in the status bar says what lies on each and how long the laser runs it; a click shows a plate, **+** adds one, and **×** takes an empty one away. *Open in xTool Studio* opens the plate shown, the sheet *xTool devices* opens one plate after the other with *Next Plate*, and *File › Save xTool Files…* saves a file for each plate. *Prepare an Order* can put its plates into the drawing, the check looks at each object on its own plate, and the chat nests onto plates, lists, adds and removes them, opens a plate in xTool Studio and saves the files. The phone shows all plates.

### Fixed

- **The phone while Promptline is off.** Promptline Lite on the home screen no longer opens black while Promptline on the computer is closed or the computer is off. The phone keeps the page, which then says that Promptline can't be reached, with *Try Again*, and connects by itself once Promptline runs again; back in front, it tries at once. After an update of Promptline the phone loads the new page by itself.

## [1.3.1](https://github.com/Dennis-Otto/promptline/compare/v1.3.0...v1.3.1) (2026-12-07)

### Fixed

- **Prepare an Order says what it saved.** The note of the files saved no longer goes away at once where the files were quicker than the preview, as when the number field gave its focus to the button; it stays until you change the order. The button waits while the files are saved, so a second click doesn't save them twice.

## [1.3.0](https://github.com/Dennis-Otto/promptline/compare/v1.2.0...v1.3.0) (2026-12-07)

### Added

- **A photo of the bed from the phone.** Where an X1 is paired, the camera button on the canvas of Promptline Lite takes a photo of the bed with the overview camera and lays it under the drawing. It moves nothing and never starts the laser.
- **The phone tells you when the agent is done.** Promptline Lite plays a short sound and buzzes as the agent ends its turn, and puts a dot in its title where it is behind another app. Where you use Home Assistant, Promptline can send a push to its app on your phone while no window and no page of a phone is in front: when the agent is done, asks you something or can't go on. *File > Phone…* sets it up, with the token kept in the keychain.
- **The material preview on the phone.** A button on the canvas of Promptline Lite shows the drawing as it will look lasered in its material, as drawn by the window, and follows each change.
- **Point at objects from the phone.** A tap on an object of the canvas of Promptline Lite frames it, and the next message points at it, as a selection in the window does: "make these red" goes to the objects you tapped.
- **Choose the project on the phone.** With more than one tab open, Promptline Lite shows a list of the projects at the top and works on the one you choose, as a click on its tab does.
- **Recipes and templates on the phone.** A button beside the field of the chat in Promptline Lite lists your recipes and your own templates. A tap runs a recipe or puts a template on the canvas, after asking for its fields where it has any.
- **Keep or discard the agent's changes from the phone.** After a turn that changed the drawing, Promptline Lite shows how many steps the agent made, with *Keep*, *Discard* and, on the canvas, *Before*, which shows the drawing as it was while you hold it. The chat of the window follows what you choose.

### Fixed

- *Before* and *Discard* in the chat now work for a turn of Codex too; they only looked for the steps of Claude Code.

## [1.2.0](https://github.com/Dennis-Otto/promptline/compare/v1.1.0...v1.2.0) (2026-12-07)

### Added

- **Promptline on your phone.** *File > Phone…* shows a QR code. Your phone scans it, and its browser shows the chat and the canvas of Promptline in your home network, with no app and nothing in the cloud. You write to the agent from the phone, add photos from its camera, stop the agent, and see each step on the canvas as it happens, with one finger to move it, two to zoom, and undo and redo. Off until you turn it on, for paired phones in your home network only, and each phone can be removed at any time.
- **Promptline Lite on the home screen.** The page of the phone goes on the home screen of an iPhone or an Android phone as an app with its own icon, without the bar of the browser. There it pairs by the six digits that the sheet shows beside the QR code.

### Changed

- **Answers that fit the chat.** Each answer of the agent ends with up to four buttons over the field of the chat, built on what it just wrote: when it asks you something, the likely answers to that question, else the likely next steps. A click sends one. They take the place of the quick actions of the selection, which show while the chat has no answer yet, and they show on the phone too.

## [1.1.0](https://github.com/Dennis-Otto/promptline/compare/v1.0.0...v1.1.0) (2026-12-07)

### Added

- **Write in between while the agent works.** While Claude Code or Codex works on a message, the field of the chat stays open: what you send waits over the field and goes to the agent at its next step, so that you can correct it as soon as it heads the wrong way, without stopping it and without losing what it did. Claude Code reads it after the tool that runs; Codex stops after its tool and goes on in the same session with your message. It shows in the chat where the agent read it, marked as written in between, and the project file keeps it there. A message the agent didn't read before Stop comes back into the field.

### Changed

- **Nesting in rows.** Parts of one outline, such as Christmas balls with a name each, coasters or tags, now also go in rows as a hand lays them, all turned the same way, each row sunk into the gaps of the one above. Nesting and *how many more fit* take the rows where they fit more: nine balls on a board that takes eight now find their eight, where before only seven fitted. With turning allowed, nesting also tries the quarter turns on its fine cells, and a series of one design nests many times faster.
- **Heights only when asked.** The heights that the red dot measured no longer stay on the canvas. A click on the step *Measure the height*, or on a photo of the bed whose height was measured with it, in the history shows them, until the history goes to another step or its panel closes.

### Fixed

- **The history in German.** Steps such as setting the process of a layer, showing or hiding it, its kerf, guides, points, icons and the constraints between points no longer show half in English. The step that sets the process of a layer now also says which process, such as *Prozess von Gravur auf Schneiden setzen*.
- **Every call of Codex has its row in the chat.** Codex numbers the steps of each run from the start, so the calls of a second message took the place of rows of the first and stayed hidden; each run now gives its calls ids of their own.

## [1.0.0](https://github.com/Dennis-Otto/promptline/compare/v0.21.0...v1.0.0) (2026-12-07)

### Changed

- **Promptline 1.0.** From this release on, the version follows Semantic Versioning, and every newer Promptline opens the projects of every older one; the page *Releases and installers* of the documentation says what that promises. The features that have not run on a device yet stay marked *Experimental*.

## [0.21.0](https://github.com/Dennis-Otto/promptline/compare/v0.20.0...v0.21.0) (2026-12-07)

### Added

- **Place on Material.** One click in the sheet of the X1 takes the photo with the height, lays the selection, else the whole drawing, onto the middle of the largest piece of material found, at its own size and turned with the piece, and opens it in xTool Studio. Where the design is larger than the piece, it says so and opens nothing. Experimental: not yet tried on an X1.
- **Prepare an Order.** File > Prepare an Order takes the orders as lines or a CSV, with quoted cells and a column Quantity or Anzahl for how many of each row, plus how many of each, the gap and whether copies may turn. It makes the copies of the selection or the drawing, lays them out on as many plates of the artboard's size as they need, each copy whole on one plate, and shows the plates side by side on the canvas while the sheet is open. It says the copies, the plates, the laser time and the price with the setup once, and saves one file for xTool Studio per plate into a folder you choose; a file already there is never overwritten.
- **A distance typed while dragging.** While a drag moves the selection, digits type how far it goes, such as 25 or 12,5; the pointer gives only the direction, straight along an axis within 10° of it, and the tag beside the pointer shows *→ 25 mm ↵*. Enter or letting go puts it there; Backspace takes a digit back, Escape cancels the drag.
- **Ctrl or Cmd with + or − zooms by a step**, as the buttons in the title bar do.
- **Report a Problem…** in the menu of the title bar, and in the menu Help on macOS. Promptline keeps its last errors on this computer only, of the app, of the page and of a page that went away, without paths, names of files, addresses or serial numbers; the sheet shows the report as it would be shared, copies it, and opens an empty issue on GitHub to paste it into. Nothing is sent by itself.
- **The keys reach the canvas.** Tab reaches the canvas, where Tab selects the objects one by one, a group as one, and Shift+Tab goes back; a screen reader hears which, such as *Rectangle selected, 2 of 5*. Past the last object the focus goes on, so that the keys never stay caught there. The arrows, Home and End go from tab to tab of the sidebar.
- **A setup at the first start.** One sheet with everything chosen already: the language, your machine, whether Claude Code and ChatGPT through Codex are installed and signed in, and a button that pairs an X1 or a C1. Each choice takes effect at once, so one button starts; the settings open it again.
- **The machine of new documents.** A new document starts on the working area of the X1 or the C1, as the setup or the settings chose.
- **The sheets show what they make, live.** The box with finger joints, the cake topper, the QR code, the material test grid, the weeding, the sticker sheet and the folding box, card and envelope draw what their numbers make on the canvas while they are open, and again with each number typed; the sheet stands at the right, beside it. Nothing is a step until its button, and Escape takes the preview away.

### Changed

- **Files of older formats will open.** A project file of an older format comes up to the format of today step by step as it opens, and saves in the format of today; one of a newer Promptline is refused with a word that a newer Promptline reads it. Files of each format so far are kept as fixtures that the tests open and save again, so that a change of the format can't leave older files behind.
- **Nudges in a row are one step.** Arrow keys that move the same selection again within a second join into one step, which one undo takes back; another selection, a pause or another step in between starts a new one.
- **The buttons name their shortcuts.** The tooltips of the zoom buttons and of the settings end with their keys, such as *Zoom In (Ctrl+=)*.
- **Tabs of the same name are told apart.** A second tab of *Sample Project* shows *Sample Project 2*, in its title and in the label of its close button.
- **The models of the chat show their whole names.** The menus of the model and the effort grow with their names and wrap onto a second line where the chat is narrow, instead of cutting them off.
- **Untested device features say so.** The measurement by the red dot, *Photo with Height* and the detail photo carry an *Experimental* badge in the sheet of the X1, whose tooltip says what moves and what to try first; [the devices page](https://dennis-otto.github.io/promptline/xtool-devices/) has a checklist for the first tests on an X1 and a C1.
- **Promptline starts with one new document.** The sample project no longer opens in a tab of its own at every start; it opens from the start page or the File menu.
- **One field to type into.** The start page no longer has a field of its own beside the chat: its button goes into the chat, where the question is answered. Below the ideas for the chat, six parts come at once without it: the box with finger joints, the cake topper, the material test, the QR code, an icon and your templates.

### Performance

- **Edits stay quick in large designs.** The check for the machine runs in a worker a moment after the last change, instead of in every paint, and finds the lines that two objects share without keeping every pair of segments: a nudge of all of the sample project takes a few dozen milliseconds instead of half a second, and four times the sample about a tenth of a second instead of eight seconds. Before, a design of some 500 objects with dense curves ran out of memory.
- **A click selects at once.** Counting how many more of a part fit sets itself up a little each frame, and keeps the silhouettes of the objects that stayed as they were; the outlines, bounds and lengths of paths are kept for their data, as a move leaves them as they were.

## [0.20.0](https://github.com/Dennis-Otto/promptline/compare/v0.19.0...v0.20.0) (2026-12-06)

### Features

- **The red dot measures the height as xTool Studio shows it.** *Measure Height* gives the height above the dot's zero, such as 49.3 mm for 3 mm plywood on the honeycomb, and the photo of the overview camera lies at it, made straight again without a second shot. The thickness field stays the material's. The reference and each point are measured precisely, as xTool Studio does. Not yet tested on an X1.
- **Several points.** *Several Points* measures up to nine points in one go, after one question: the sheet shows their mean and how far they spread, and the photo lies at the mean. The agent does the same with `measure_height`.
- **Photos and measurements in the history.** Each photo of the bed and each measurement is a step of the history; a click on a measurement shows a mark with its height at each point it measured. *Forget* drops the height, as a step too.
- **The question before the head moves looks like the app.** A small window of Promptline asks, in its light or dark look and the accent of the system, instead of the message box of Windows or macOS; only that window can answer it.
- **Arrows in number fields.** Each number field of the inspector and the sheets has small arrows up and down inside it at its right: a click steps the number by 1, with Shift by 10, with Alt by 0.1, as the arrow keys do. The fields of *Repeat* stand two in a row, so that their names show in full.
- **A shorter + menu.** The shapes and parts lie in tiles with an icon, in groups side by side, so that the menu fits without a long scroll bar; the hint of the item under the pointer shows at its foot.
- **Fonts with a preview everywhere.** The font of the cake topper is chosen from the list that shows each font in the name typed, as for a text.

### Bug fixes

- The tabs of the side panel stay on one row when the panel is drawn wider.
- The chat fades out at its edge when scrolled halfway, with room above the buttons, instead of cutting a line in half.
- The cake topper forgets that it needs a name as soon as one is typed.
- The artboard offers only the X1 and the C1, besides *Portrait ⇄ landscape* and *Fit to content*; A4, A3 and 300 × 200 mm are gone.

## [0.19.0](https://github.com/Dennis-Otto/promptline/compare/v0.18.0...v0.19.0) (2026-12-06)

### Features

- **Weeding lines and a frame for vinyl:** *Weeding…* in the inspector, or `add_weeding` in the chat, draws a frame around the design at a margin and lines across, down or both through the empty space between its parts, on the layer that cuts it. The lines run from the frame to the frame and stop the margin before each part, so that the vinyl around the design peels off in pieces.
- **Folding boxes, cards and envelopes:** the *+* of the tools adds a folding box with a tuck at each end, a greeting card folded once and an envelope for a card, each from a sheet of its few numbers, or `add_folding` in the chat. The outline is cut and the folds are scored, pressed on the C1 and engraved lightly on the X1; the inspector and `update_folding` change the numbers later.
- **The rest of a sheet:** with the last scan of the C1 under the drawing, *Find free area* in the sheet of the C1, or `set_material_zone` with `scan` in the chat, makes the zone for nesting what of a sheet used before is still blank: 3 mm clear of its edges, the holes of earlier cuts and anything printed or cut on it.
- **Cutting out what is printed:** print shapes on paper, scan the sheet at the C1, and *Cut around print* in the sheet of the C1, or `cut_scan` in the chat, fetches the scan and draws a cut line 1.5 mm around each printed shape as one step, with dust left out and close shapes joined. The lines lie where the print lies on the mat.
- **Kiss cuts and die cuts on the C1:** the row of a layer that cuts on the artboard of the C1 chooses a kiss cut, through a sticker only, or a die cut through its backing too, which the export gives xTool Studio as its half and full cut; `update_layer` takes `cutMode`.
- **Sticker sheets:** *Sticker sheet…* in the inspector, or `add_sticker_sheet` in the chat, fills A4, A5, the mat of the C1 or a custom size with copies of a sticker at a gap, in rows shifted to come closer and turned where that fits more. Each sticker is cut out through its backing by default, or all are kiss cut on the sheet; registration marks go at its corners where the sticker is printed, and the sheet remembers the last choice.
- **Peel tabs and peel borders:** a die-cut sticker gets a small round tab at its sharpest corner with a kiss cut across the tab's base, or a border cut through around its kiss-cut contour, from the sticker sheet, *Add peel tabs* in the inspector and the context menu, or `add_peel_tabs`. The kiss cuts go on a layer below the cuts through, so that the C1 runs them first.

## [0.18.0](https://github.com/Dennis-Otto/promptline/compare/v0.17.0...v0.18.0) (2026-12-06)

### Features

- **How many more fit:** select a part, or a group, and the inspector says at once how many more copies of it fit onto the free material, such as "7× more fit": the material that the camera of the X1 found, or else the artboard, beside what lies there already, by the real shapes as nesting lays them. *Place* puts them there as one step. The chat counts and places them with the new tool `count_fits`, and the canvas shows each copy as it is laid.
- **Fit a text into a shape:** select a text and a closed shape, such as a name and a heart, a coaster or a plate, and *Fit text* in the inspector makes the text as large as its letters fit into the shape, 2 mm from its edge, in its middle; by the outlines of the letters, not their box. With *Wrap* its words may break into two or three lines where that makes them larger. One step, which undo takes back; the chat does it with the new tool `fit_text_in_shape`.
- **Bridges for a stencil, and letters joined:** select a text or the path of letters, and under *Letters* in the inspector *Bridges* holds each island of the letters, such as the middle of an O, an A or an 8, by one bridge across its stroke at the width given, the shortest that keeps it held and away from where it runs thin, so that nothing falls out when the laser cuts it. *Join* welds the letters into one piece instead: united where they touch, joined by short connectors just above their line where they don't, the dot of an i to its stem, and along a bar under them where *Bar* is ticked. Each is one step; the chat does them with the new tools `add_stencil_bridges` and `weld_letters`.
- **Cake topper:** *Cake Topper…* in the + menu makes a name to cut in a font of your choice, its letters welded into one piece, standing on one stake or two with their length, width and point, and a bar under the letters unless you switch it off. It keeps its numbers, as a box does: the inspector changes the name, the font and every number, and the topper is drawn anew. The chat makes and changes toppers with the new tools `add_cake_topper` and `update_cake_topper`.
- **Personalise the pieces found on the bed:** where the camera of the X1 found pieces of material, such as wooden tags or slices of a branch laid out at random, *On the pieces found* in the sheet of a series lays each name of the list onto a piece of its own, rows from the top and each from the left: in the middle of the piece, turned as it lies, and smaller where the piece is smaller, never larger. One step, which undo takes back; names left over are said, and pieces left over stay empty. The chat does it with `make_series` and its new parameter `onPieces`.

## [0.17.0](https://github.com/Dennis-Otto/promptline/compare/v0.16.0...v0.17.0) (2026-12-06)

### Features

- **Icons:** the "+" of the tools has a library of icons, the free icons of Lucide. A word in English or German, such as *Herz*, finds them, and a click puts one into the drawing as the area that its lines cover: a filled outline, 30 mm unless you set another size, on the layer you choose, to cut or engrave. The chat finds and places them too, as in "Put a heart on the lid".
- **Projects of xTool Studio:** a file `.xs` opens in Promptline: by *Open*, by *Import* into the drawing, dropped onto the window, or sent in the chat, which imports it with `import_xs`. Its objects come in where xTool Studio draws them, the texts by the outlines of their letters, with a layer for each process and the power, speed and passes of the project, its groups, and the working area of its X1 or C1. What Promptline can't read yet, it names.
- **My templates:** *My Templates* in the "+" keeps the selection, or the whole drawing, as a template of your own under a name, with a small picture, for every project. A text that says `{Name}` and a parameter that is a number become its fields: a click on the template shows them, and Enter puts it into the drawing with what you typed, as one step. The pencil renames a template, the bin deletes it, and the chat lists, saves and puts them in too, as in "Take my template Door sign with the name Probe".
- **Variants side by side:** ask the chat for variants, and it lays two or three drafts side by side: A on the artboard, B and C each on a sheet like it to the right, and the view shows them all. A click on *Take Variant B* above one keeps it on the artboard and removes the others, in one step that undo takes back; "take B" in the chat does the same. Until you pick, the export, the check and the price go by A alone.

## [0.16.0](https://github.com/Dennis-Otto/promptline/compare/v0.15.3...v0.16.0) (2026-12-06)

### Features

- **The material from the photo:** after a photo of the X1, the sheet suggests the material that the largest piece looks like, from its colour and grain, such as *Looks like poplar plywood · Use*. One click chooses the preset and sets the power and speed of each layer for it; the chat hears the same suggestion with how sure it is. It is a guess, never a switch of its own, and clear acrylic isn't found. A preset for walnut plywood 3 mm comes with it.
- **Photo with thickness:** *Photo with Thickness* in the sheet of the laser takes the photo of the X1, finds the largest piece on it, and, once the message box of the system lets the head move, measures it with the red dot at the point deepest inside it. The same photo is then made straight for the thickness measured, and the field takes it. Where nothing is measured, the photo stays as for the field's thickness. The chat does the same with `capture_bed` and `measure: true`. Not yet tested on an X1.
- **Jigsaw puzzle:** *Jigsaw Puzzle* in the + menu fills an area, or covers the picture selected, with pieces to cut: columns and rows, the size of the knobs, a seed that draws other knobs, and a frame around the pieces or none. It keeps its numbers, so the inspector changes them afterwards and a resize fills the new area with as many pieces. The lines go onto a layer that cuts, and a picture stays on its layer to engrave. The chat makes and changes one with `add_puzzle`.
- **Layered picture:** *Layered Picture…* in the inspector of a picture makes it into 2 to 6 sheets of plywood to cut and stack, by even steps of brightness or by its own tones: the lowest a full plate, each higher one with more of the dark cut away, all in the same frame with the number of the sheet engraved small in a corner. The sheet shows them stacked in the colours of the material as the choice changes, and the sheets lie side by side below the picture. The chat does the same with `make_layered_picture`.
- **Detail photo:** *Detail Photo (Close Camera)* in the sheet of the X1 photographs the selection, the largest piece or the whole bed with the close camera, part by part as the head moves in a grid, and joins the photos into one sharp photo, their seams blended. It replaces the photo of the bed, with the material and the zone found on it. A message box of the system asks first and says how long it takes; the sheet shows how far it is and cancels after the photo of the moment, and the head goes home at the end, on a cancel and on an error. The chat does the same with `capture_detail_photo`. Not yet tested on an X1.

## [0.15.3](https://github.com/Dennis-Otto/promptline/compare/v0.15.2...v0.15.3) (2026-12-06)

### Bug fixes

- **Space below the newest message:** in a chat longer than its panel, the newest message no longer touches the dots of Claude Code or Codex at work. The chat scrolls to its very end, the space below the message too, and keeps following the reply as it grows.
- **Only the devices that Promptline supports:** the artboard, the button in the title bar and the chat no longer offer the xTool O1, which Promptline doesn't support yet. A drawing that was set up for the O1 opens as before, as a drawing of its size without a machine.
- **Pair a device:** the search no longer offers the X1 or C1 that is paired already, known by its serial number or else by its address. Where it finds only paired devices, the sheet says so and asks for the address of the other one.

## [0.15.2](https://github.com/Dennis-Otto/promptline/compare/v0.15.1...v0.15.2) (2026-12-06)

### Bug fixes

- **Tests close at once:** a run of the app by a test or a script that sets `PROMPTLINE_DISCARD_ON_CLOSE=1` closes its window without asking whether to save the changes, so that no question stays open on the screen and waits for an answer that never comes.
- **Photos of the X1 too bright:** the photo of the bed came out blown to white because Promptline took it 0.8 s after the fill light went on, before the camera had measured the new light. Promptline now waits as long as xTool Studio does, 3 s when the light goes on in the dark and 2 s when it gets brighter, and takes a photo that is still blown out again, up to three times, keeping the least bright.

## [0.15.1](https://github.com/Dennis-Otto/promptline/compare/v0.15.0...v0.15.1) (2026-12-06)

### Bug fixes

- **Open in xTool Studio on the X1:** the objects lie on the same material in xTool Studio as on the photo in Promptline. xTool Studio's canvas of the X1 is its overview camera's frame, which begins 92 mm left of and 13 mm above the laser's origin; the project now moves the objects by that much, or by where the photo in the document lies.
- **Size and place of the photo of the X1:** the photo of the bed has the size and place that xTool Studio gives it. Promptline straightened it for a honeycomb about 10 mm too high, which made material about 3 % too large, and placed it 25 mm too far right and 20 mm too high. Both numbers now come from xTool Studio: the laser's origin at its co2Origin, and the honeycomb 56 mm above the zero from which the red dot counts. Take the photo again to get the new size.
- **Measured thickness:** the red dot gives the thickness of the material on the honeycomb, 3 mm for 3 mm plywood, instead of the height above the dot's zero, 59 mm, which xTool Studio shows. Material without the honeycomb measures 0 mm, and its photo is straightened where the dot found it.

## [0.15.0](https://github.com/Dennis-Otto/promptline/compare/v0.14.1...v0.15.0) (2026-12-06)

### Features

- **Watch the nesting live:** while the window or an agent nests parts, the canvas shows each way it tries, one after the other, and a capsule above the canvas says what it does, such as "Try 7". While `import_svg` looks for the largest size, the canvas shows every size it tries and whether it fits ("126.5 mm fits"), and the row of the tool in the chat says the same. Nesting in the window no longer freezes it while it searches.
- **Watch the agent think:** the chat shows what Claude Code thinks as a summary that grows while it thinks and then folds away under its heading, and its answer appears word by word as it writes. The row of a tool shows as soon as the agent starts to call it. Codex shows its thoughts once it has thought them. A Claude Code that doesn't know the summaries goes on without them.

### Bug fixes

- **Copy in the chat:** your own messages have a copy button, as the replies of the agent have. Text marked in the chat copies with Ctrl+C (and ⌘C on macOS) instead of the selection of the canvas, and a right click on text opens a menu with Copy, or in a field with Cut, Copy, Paste and Select All.

## [0.14.1](https://github.com/Dennis-Otto/promptline/compare/v0.14.0...v0.14.1) (2026-12-06)

### Bug fixes

- **SVG files keep their outlines:** an SVG file that sets its paint on the `svg` element itself, such as `fill="none" stroke="#000000"`, came in with every shape filled black, its inner lines hidden in the black; so did a file whose styles name classes, as Illustrator and CorelDRAW write them. The import, the chat with `import_svg` and pasting now take the paint of the `svg` element and the rules of the classes of its styles.

## [0.14.0](https://github.com/Dennis-Otto/promptline/compare/v0.13.0...v0.14.0) (2026-12-06)

### Features

- **An astronomical clock as the sample project:** the first tab now opens the kit of an astronomical clock on the whole working area of the X1, to cut from 3 mm birch plywood. Its dial carries the plate of an astrolabe for 50° north, its circles of altitude and azimuth scored, day, twilight and night engraved in greys, and twice twelve Roman hours. Beside it lie five involute wheels that mesh, each turned so that its teeth stand in the gaps of the next, whose module the parameter Modul drives, a Graham escape wheel, the pendulum, the hands of the sun and the moon, a disc of the phases of the moon and a comb that tests the kerf in the thickness of the parameter Dicke. The check of the machine finds nothing in it, and each layer has the values of the X1 for birch.
- **SVG files from the chat:** send SVG files with a message, such as "place these eight on the board, all the same size, as large as they fit", and the chat places them with the new tool `import_svg`. Each drawing becomes a group named after its file, and all take one size: the longer side of what each draws, without the empty margin of its file. With fill, the tool finds the largest size at which nesting fits them all onto the material, or the artboard, and nests them there.

### Bug fixes

- **The chat hung on SVG files:** asked to place SVG files that came with a message, the agent tried them as pictures, then read each file and wrote its paths out again, which took many minutes and looked as if the chat hung. It now places them with `import_svg` in seconds.
- **Formulas from an agent:** an agent that gave an object the formula of one field over the MCP server, such as `{"width": "length - 2*thickness"}`, got an error that named every other field, and nothing changed. The formula now takes, as the description of the tool says.
- **Switching tabs on macOS and Linux:** while the chat of a tab still had Claude Code running, switching to another tab, closing the tab or stopping the chat failed with "Maximum call stack size exceeded", and the other tab didn't open. The process of the chat now ends as it should.
- **Names in a series stay in the middle:** a text that keeps to the centre of another object, such as the name on a key ring, sat off its middle in each copy of a series whose words were shorter or longer than `{Name}`. Each copy now has its words in the middle.

## [0.13.0](https://github.com/Dennis-Otto/promptline/compare/v0.12.0...v0.13.0) (2026-12-06)

### Features

- The thickness is measured as in xTool Studio: *Measure Thickness* in the sheet of the X1, then a click on the material in the picture. The head moves there, the red dot measures, raising the bed for a moment where the material lies low, and the head moves back; the message box of the system asks first. Not yet tested on an X1.
- The title bar names the device that the drawing is set up for, *xTool X1* for instance, in place of the laser's icon, and *File › xTool Devices…* opens the sheet as well.

### Bug fixes

- The buttons of the sheet of the X1 no longer break their labels onto two lines in German.
- Taking a photo or measuring puts the start page of an empty tab aside, which hid the middle of the bed.

## [0.12.0](https://github.com/Dennis-Otto/promptline/compare/v0.11.0...v0.12.0) (2026-12-06)

### Features

- The sheet *xTool devices* lists the X1 and the C1 with their working area and address: a click uses a device and sets the artboard to its working area as one step, *Pair a device* searches for both at once, and the bin forgets a pairing.

## [0.11.0](https://github.com/Dennis-Otto/promptline/compare/v0.10.0...v0.11.0) (2026-12-06)

### Features

- The C1 Color Cutter links to Promptline: the sheet xTool devices finds it in the network, pairs it by its button and fetches its last scan of the mat, which lies under the drawing in mm, made straight by the calibration that the C1 keeps. Promptline starts no scan, as a scan pulls the mat through.
- The material on the mat is found as on a photo of the X1, the bare mat left out by its colour beside its grid, so that the chat nests the parts on it.
- The chat fetches that scan with fetch_c1_scan, with the material found on it; read_bed says whether a C1 is paired.

## [0.10.0](https://github.com/Dennis-Otto/promptline/compare/v0.9.0...v0.10.0) (2026-12-06)

### Features

- The chat answers sooner from its second message on: Claude Code runs as one process for the chat, which waits for the next message, instead of starting and loading its session again for each one. It ends with the chat of its tab, with the window and with the app, and a start after a crash ends one that outlived it.
- The list of models of the chat has Automatic: Opus for new designs, long messages and files, Haiku for a short change in a chat that goes on, switched without a restart.
- Pictures are made in the background: the chat goes on while they take their minute or two, shows how long they run, and the agent can hold their place on the drawing with a placeholder or wait for them with wait_for_pictures.
- The preview that the agent looks at is 768 pixels on its longer side instead of 1024, which costs about 43 % fewer tokens.
- A group keeps each of its objects on its layer, so a sign whose outline is cut and whose text is engraved stays one group without losing its processes.
- Nesting keeps a margin from the edges of the artboard, 3 mm unless given, and nests the panels of a box each on its own while they stay in their group and the box stays parametric.
- Poplar plywood of 3, 4 and 6 mm among the materials, and each material to cut names its kerf, which its layers to cut take and the export makes up for.
- The size of a text can be given as the height of its capitals, as "letters 12 mm high" means, in the chat and in the inspector.
- Four single-line fonts to engrave letters as lines, Hershey Sans, Hershey Script, EMS Readability and EMS Allure, with the umlauts: a text in one is a stroke without fill, on a layer that scores.

## [0.9.0](https://github.com/Dennis-Otto/promptline/compare/v0.8.0...v0.9.0) (2026-12-06)

### Features

- The chat answers faster: Claude Code starts without its own tools and skills, which made each request about ten times as long, and gets the tools of Promptline at once instead of searching for them at every message. The agent is asked to work in few rounds, with one preview at the end.
- A list under the chat sets its pace, Fast, Balanced or Thorough: how long the model thinks before each step, for Claude Code and for Codex.
- The sheet of the X1 measures the thickness of the material with its red dot: first the empty bed, then the material, each only after a message box of the system asks, since the head may move. Not yet tested on an X1.
- Promptline is ready to read the last scan of an O1 and of a C1, which moves nothing, and to place the scan of the C1 on its mat by its calibration; the window doesn't offer it yet, and neither has been tested on the device. A new page describes what Promptline asks each xTool device for.

## [0.8.0](https://github.com/Dennis-Otto/promptline/compare/v0.7.0...v0.8.0) (2026-12-06)

### Features

- The settings allow an MCP client of your own, such as Claude Code in a terminal, by its name: each gets a token of its own, shown once with the command that adds Promptline, and a client revoked gets 401 at its next call. Promptline keeps only the hash of each token.
- The end-to-end test compares the canvas with the exported SVG, pixel by pixel.
- A picture placed from the chat keeps its prompt, its provider and its model, which the inspector shows.
- Pictures can also come from the OpenAI API with a key of your own, which the keychain of the system keeps.

## [0.7.0](https://github.com/Dennis-Otto/promptline/compare/v0.6.0...v0.7.0) (2026-12-06)

### Features

- A point of a path stays on another point, at a distance from it, or mirrored to it about a side; the curves at a point stay tangent as their handles move; and a point pinned on a corner or a point of another object follows that object wherever it goes.
- A slot with round ends joins the parts of the + menu, its ends true arcs for the laser.
- The numbers of a parametric shape or part take formulas, so that a parameter changes the teeth of a gear or the length of a slot.
- The new panel *Aufbau* shows the feature tree: the parameters, and each parametric object after those it depends on, with what it comes from. The chat reads it with `get_feature_tree`.

## [0.6.0](https://github.com/Dennis-Otto/promptline/compare/v0.5.0...v0.6.0) (2026-12-06)

### Features

- **Your machine on the artboard:** the inspector of the artboard makes it the working area of the xTool X1, O1 or C1 with one button, and "Save as my machine" keeps any other size as a machine of your own, with its name, the finest detail it makes and the lines per mm at which it engraves. The export to xTool Studio and the check go by the machine that the artboard names, also when you turn it.
- **A check that knows the machine:** besides what lies beyond the artboard, the check now finds parts beyond the working area of the machine, processes that the machine doesn't offer (such as cutting on the O1), lines that two objects share and the laser would follow twice, parts to cut whose outlines cross, and details or gaps narrower than the kerf of the layer or the finest detail of the machine. The assistant gets the same findings with check_document, lists the machines with list_machines, and sets one with set_artboard.
- **Raster engraving at the machine's resolution:** two more kinds of dots, Jarvis–Judice–Ninke and Stucki, which stay calm in even greys. A picture is engraved at the lines per mm of its machine, or at its own in the new field "Lines/mm", so that xTool Studio gets the dots one to one. The dots are made in the background, so the window stays responsive with a large photo, and zoomed in, the canvas shows each dot sharp, as the laser burns it.

### Bug fixes

- **Optimised pictures in the chat:** "optimize" of engrave_picture now gives the dots of Floyd and Steinberg, as the button in the inspector does, instead of Atkinson's.

## [0.5.0](https://github.com/Dennis-Otto/promptline/compare/v0.4.0...v0.5.0) (2026-12-05)

### Features

- **The camera of your X1:** the new camera button in the title bar pairs Promptline with your xTool X1 in the same network. Promptline finds it by itself, or by the IP address you enter, and you allow it once by the button on the laser. Promptline never starts a job: the laser stays with xTool Studio.
  - **The bed under your drawing:** "Foto aufnehmen" takes a photo of the bed with the overview camera in the lid or the close camera beside the laser head. The fill light comes on for the photo, never dimmer than you left it, and goes back as it was. The photo lies true to scale under the drawing, for the thickness of your material, from the material preset or the field. Like xTool Studio, it shows the whole bed, beyond the laser's reach under a light veil, and "Fit" shows all of it. You choose whether the canvas shows it and whether the project keeps it.
  - **Material found:** Promptline finds the material on the bed, within the laser's reach: plywood, MDF or acrylic on the honeycomb or the slats, offcuts with holes cut out, and burns of earlier jobs. The zone where parts belong keeps 3 mm from every edge, hole and burn, and the canvas outlines it in green. Clear acrylic shows the honeycomb through it; the assistant then asks you where it lies.
  - **Parts on the material:** the assistant photographs the bed with capture_bed and places your parts on the material with nest_objects, by their shapes, in one step that Undo takes back. set_material_zone sets the zone by hand, and read_bed tells the assistant what the document knows of the bed.
  - **Test cross:** "Testkreuz hinzufügen" adds five crosses on a scoring layer. Score them in xTool Studio on card that lies under all five, then "Kamera ausrichten" finds them on a photo and aligns the camera with the laser, and with two crosses or more the height of the bed too.

## [0.4.0](https://github.com/Dennis-Otto/promptline/compare/v0.3.1...v0.4.0) (2026-12-05)

### Features

- **Vectorize for the laser:** "Für Laser vektorisieren …" in the inspector of a picture, and the assistant of the chat with vectorize_picture, turn a picture into a drawing for the laser:
  - **Outlines** become smooth Bézier curves with sharp corners where the picture has them, instead of the steps of its pixels: a circle is a few curves, a square four lines. They go filled on a layer that engraves vectors.
  - **Middle lines** of line art become single lines on a layer that scores, for drawings to score rather than fill.
  - **Prepared by the AI:** the picture model first turns a photo into a clean black line drawing or a silhouette on white, then it is vectorized.
  - The picture goes, unless you keep it, and the drawing can be saved as an SVG file too.

## [0.3.1](https://github.com/Dennis-Otto/promptline/compare/v0.3.0...v0.3.1) (2026-12-02)

### Bug fixes

- **Pictures reach xTool Studio:** "In xTool Studio öffnen" took no pictures along, so a photo or a drawn picture was missing there. Now each picture goes along as a bitmap to engrave. One that Promptline engraves already goes dot by dot as you see it, and xTool Studio passes it through as it is; in greys, it engraves the greys. A picture as it came is left to xTool Studio's own dots.
- **An outline on an engraving layer is a line:** a shape without a fill on a layer that engraves, such as a frame, went to xTool Studio as a filled engraving. It goes as a line engraving now.

## [0.3.0](https://github.com/Dennis-Otto/promptline/compare/v0.2.3...v0.3.0) (2026-12-02)

### Features

- **Nesting by shape:** "Verschachteln" packs parts by their real outlines, not their boxes. The points of a star reach into the gaps of the next, and the gap between parts is measured to the lines themselves. The nester tries several orders and strip widths and keeps the one that leaves the least material over. Ten stars of 90 mm take about 28 % less than before. A part may lie half round, which keeps the grain of wood; with "Teile drehen", in any step of 15°. The agent's nest_objects nests the same way.
- **Links in the chat:** an address in your message is loaded for the assistant, which has no web of its own. A picture or a PDF goes with the message as a file, which the assistant can place on the drawing. A page, an SVG or a text goes in as its text. Where an address can't be loaded, the assistant is told why.
- **Tables in the chat:** the assistant's answers show Markdown tables, such as a price per item, as tables with aligned columns, and headings as headings.
- **Material test with labelled axes and a title:** "Leistung (%)" stands upright beside the powers and "Geschwindigkeit (mm/s)" over the speeds, each number centred on its row or column. An optional title, such as the material, goes over the grid, to tell several tests apart. The agent's add_test_grid takes the title and the words of the axes too.
- **Arrow keys on every number:** the arrow keys up and down step every number of the inspector, such as the teeth of a gear, the points of a star or the sides of a polygon. Shift steps by 10 and Alt by 0.1.
- **The X1 by default:** a new document has the working area of the xTool X1, 615 × 320 mm.

### Bug fixes

- **Bemaßen is a toggle:** a second click takes the dimension lines of the selection away again, instead of stacking another set. Sets that earlier clicks stacked go at once too.
- **The material test reaches xTool Studio with its values:** on an artboard that is no machine's working area, the project for xTool Studio now names the X1. xTool Studio then takes the power, speed and passes of each square.
- **The artboard is no longer hidden behind the chat:** at the start and as the window or the sidebar change, the artboard fits into the space beside the sidebar until you zoom or move it yourself.
- **The chat field stays at the bottom:** only the messages scroll above it. The text above it no longer jumps with each letter you type, and the newest message stays in view as the field grows.

## [0.2.3](https://github.com/Dennis-Otto/promptline/compare/v0.2.2...v0.2.3) (2026-12-02)

### Bug fixes

- **Sharp installer on Windows:** the installer draws its text at the scale of the display. At 125 % or more, Windows no longer enlarges it as a blurred picture.

## [0.2.2](https://github.com/Dennis-Otto/promptline/compare/v0.2.1...v0.2.2) (2026-12-02)

### Bug fixes

- **The chat stays in your language:** the assistant writes every message of a turn in the language of your message, its short notes between the steps too. It no longer drifts into English because the tools of Promptline answer in English. The review after a turn keeps that language as well. Where a message doesn't show its language, as in "Coaster 90 mm", the language of the app counts.

## [0.2.1](https://github.com/Dennis-Otto/promptline/compare/v0.2.0...v0.2.1) (2026-12-02)

### Features

- **An icon of its own:** Promptline has a logo. A prompt "›" becomes a line of a vector with its anchor and handle, which ends in the spark of the laser. It is the icon of the app, its installers and the taskbar.
- **Configurable material test:** "Materialtest …" in the "+" menu opens a sheet. In it you choose the process, the powers and the speeds from one value to another in so many rows and columns, the passes, the size of a square and the space between. A line says how many squares that makes and how large the grid is. The agent's add_test_grid also takes the passes.
- **The "+" menu explains itself:** it opens as a menu of Promptline in groups, Formen, Teile zum Schneiden, Werkstatt and Bilder. Each entry has a line that says what it makes, such as what registration marks are for.
- **Explanations on hover:** the buttons and groups of the inspector, the dithering modes of a picture, the process of a layer, the material, and the ideas of the start page now say what they do when the pointer rests on them.

### Bug fixes

- **Pictures engrave cleanly:** a picture with a transparent background no longer turns white where nothing is: what the laser leaves stays clear. A picture is drawn smoothly at every zoom, without the coarse dots of a picture made smaller. "Für Gravur optimieren" now uses Floyd and Steinberg's finer dots instead of Atkinson's, which lost the darkest and lightest tones of a photo.
- **Dark mode:** the text of the start page, placeholders, the lists of the layers and the material, the fields of the lasers, the sheets and the QR code's buttons are readable in dark mode, on surfaces that no longer let the drawing shine through.

### Security

- **Building the installers:** electron-builder now unpacks its downloads with node-tar 8.0.5 instead of 7.5.24, which had sixteen advisories about symlinks and PAX headers that let an archive write outside its folder. Only the build used it; the app itself never contained it.

## [0.2.0](https://github.com/Dennis-Otto/promptline/compare/v0.1.0...v0.2.0) (2026-12-02)

### Features

- **The agent places pictures:** a PNG or JPEG sent with a message of the chat comes onto the drawing where the agent says, at the size it says in its proportions, on a layer of its own for raster engraving. Only the pictures of the chat can be placed; no client of the MCP server reads any other file through it.
- **Start page:** a new, empty tab asks "Was möchtest du machen?" first and sends the answer to the chat. Under it are ideas that start a chat (name plate, coasters, box, sticker from a photo, key rings, Christmas ornament), your recipes, the projects opened last, and the sample project.
- **Command palette:** Ctrl+K (⌘K on macOS) opens one field. What you type goes to the chat first, with the selection; below it are every command of the menus, your recipes and the panels.
- **Quick actions:** chips over the chat field fit what is selected, such as "Hintergrund entfernen" and "Sticker daraus" for a picture, "Text biegen" for a text, or "Für den Laser prüfen" for the whole drawing. Each sends its message to the chat with the selection.
- **Recipes:** the bookmark on a message of yours keeps it as a recipe, with the messages after it if you want. A recipe runs again from the start page or the palette; words in braces such as {Name} are asked for each time.
- **The assistant checks its work:** after a turn that changed the drawing, Promptline checks it for the machine. New problems, such as parts beyond the artboard, open lines to cut, lines on each other or parts too small, go back to the assistant once, to fix or explain. It can be turned off in the settings. Both agents now also read how a turn in Promptline goes well.
- **Sticker from a photo in one step:** the agent's new sticker_from_picture tool has ChatGPT free the subject onto white, as a photo or a cartoon. The result takes the place of the picture, is printed, and gets its cut contour and registration marks.
- **Chat and picture model under the chat:** two dropdowns under the message field choose who chats, Claude (Standard, Opus, Sonnet, Haiku) or ChatGPT through the Codex app in any model of its catalog, and what makes the pictures, ChatGPT's gpt-image-2 or none. Both can change at any time in a chat. Each agent keeps its own session, and the one that takes over is told the turns it missed, so the conversation goes on. Codex in the chat has only the tools of Promptline: no shell, no web search, no apps or browser. The token of Promptline's server reaches it in the environment, not on the command line. The choice of Claude's model moved from the settings to the chat.
- **Pictures from Codex:** the agent of the chat makes pictures with Codex, the app of OpenAI signed in with ChatGPT, without a key: "generate four pictures of …", "remove the background", "make it a cartoon", "prepare it for engraving", from a picture of the chat or of the drawing. The new pictures come as a slideshow in the chat, with arrows and thumbnails; "Im Chat behalten" keeps the one shown, "Auf die Zeichenfläche" places it in the middle of the artboard. A picture of the drawing that the user asks to change is replaced in place, a step that the chat shows before and after like any other.
- **Dimension lines and distances:** "Bemaßen" in the inspector adds the width above the selection and its height to its left as dimension lines with their figures in mm. They are helpers on a layer "Bemaßung" that no export takes, grouped to move or delete at once; the agent adds them with add_dimensions. While a selection moves, orange lines with their lengths show its distance to the nearest object on each side, or to the edge of the artboard, and it snaps to the middle between two neighbours.
- **Optimised for engraving:** "Für Gravur optimieren" in the inspector of a picture, and the agent of the chat, set what suits most pictures for a laser at once: Atkinson's dots, which keep the light parts light, the greys stretched to their whole range, sharpened, a little harder and lighter in the middle greys, swapped on a dark material. "Tonwerte automatisch" stretches the greys alone, "Schärfe" (0 to 3) brings out edges and fine details before the dots are made.
- **Time of the job and cut order:** with nothing selected the inspector says how long the laser runs the design ("Laufzeit"), from the power, speed and passes of each layer, engraved areas line by line and the moves between the objects. "Schnittreihenfolge optimieren" puts each cutting layer in a better order: the holes of a part before the part, which would fall and shift once cut free, and from each to the nearest next. The agent gets the time with check_document and orders the cuts with order_cuts.
- **Material preview:** the palette button in the status bar (or "Materialvorschau" in the menu of the canvas) shows the design as it comes out of the laser. The sheet is in the colour of the material the layers are set to, with wood grain on plywood. Engravings take the colour of the burn, or a frosted white on acrylic and a bright mark on anodised aluminium and slate. Cuts show as the dark line of a burnt edge, pictures are burnt into the material, and helpers and layers the laser leaves are not shown. A light fill stays the material, as white means "not lasered". "Materialvorschau speichern …" saves it as a PNG of 200 dpi for a customer to approve.
- **Materials:** the menu "Material …" of the layers sets what the laser does on each layer for a material, by the process of the layer: birch plywood 3 and 6 mm, MDF, cast acrylic, leather, card, anodised aluminium and slate, as the X1 of 55 W of CO2 starts on them. Each layer shows its power, speed and passes under it, to change by hand; "In xTool Studio öffnen" gives them to the objects of the layer. The agent sets them with set_material or update_layer.
- **Parts of the workshop:** the "+" menu makes six new parametric parts to cut, whose numbers the inspector changes. They are an involute **gear** (teeth, module, bore), a **kerf test comb** whose slots are each a step narrower than the material, **dovetail** boards with tails and their sockets, the **T-slot** of a screw and its nut, a **tag** with round corners and a hole, and a round **coaster** with a scalloped or plain edge. Scaled the same both ways, a part keeps its numbers, larger. The agent adds and changes them with add_part.
- **Price calculator:** with nothing selected, the inspector reckons the price of the job for a quantity. It counts the material of the box around the parts, the laser time at the rate of a machine hour, the setup of the order once, and a markup on all of it, and shows the price per piece and the total. The rates are new settings under "Preise": machine hour, setup per order, material per m², markup. The agent reckons a price with estimate_price, by those rates or others it gives. The time and the cut order of a document are now reckoned once per change, not on every frame.
- **Print and cut:** "Passermarken" in the "+" menu adds registration marks at the corners of the artboard. They are filled circles printed with the design, which the camera of the C1, or of a laser after a printer, finds to lay the cut onto the print. With three marks, the bottom right corner stays free so the camera knows which way the sheet lies. "Sticker" beside the contour in the inspector prints the selection and cuts its contour at the distance on the layer that cuts; a picture's contour follows what it shows. The agent does both with add_registration_marks and make_sticker, for example after removing a picture's background.
- **Series:** a design whose texts say {Name}, or the name of another column, makes a copy for each line of a list of names or each row of a table of orders: "Serie erstellen …" in the inspector takes the lines, each copy's texts take the values of its line, and all are nested on the artboard, each a group of its own; what doesn't fit is said. The agent makes one with make_series, also from a CSV sent with the chat.
- **Material test grid:** "Materialtest" in the menu of "+" adds a square of each power with each speed, each on a layer of its own whose laser has those values, labelled with the powers and the speeds. Engraved once on a new material, it shows which values suit it; the layer of the best square has them. The agent adds one for cutting, scoring or engraving with add_test_grid.
- **Updates in the window:** an installed Promptline looks for a new release at its start and every six hours, or when you choose *Nach Updates suchen …* in the menu. When it finds one, an **Update** button appears in the title bar. It opens a sheet that shows what is new, from the changelog of the release. *Laden und installieren* downloads it with a progress bar, and when it is done the sheet offers *Jetzt neu starten*; with *Später* it installs when the app quits. If the update can't install, as on a Mac without a signature of Apple, the sheet says why and opens the download page.

### Changes

- **The agent sizes and turns pictures:** given a width or a height alone, a picture keeps its proportions; any object turns to an angle about the middle of its box.
- The start page asks "Was möchtest du machen?", as Promptline makes more than laser cuts.

### Fixed

- The power, speed and passes of a layer now stand on a row of their own in the layers panel, instead of squeezing the name of the layer into a narrow column.
- **Settings in xTool Studio:** a project that "In xTool Studio öffnen" writes has a profile of each processing type that its objects have, bound to them, so that the overview of the settings of xTool Studio lists each one. The laser starts as xTool Studio starts a new object, at 1 % of the power, 20 mm/s and once, for the user to set for the material.

## 0.1.0 (2026-12-01)

### Features

- **Before and after a turn of the agent:** the steps of a turn have *Before* beside *Keep* and *Undo them*, which, held down, shows the drawing as it was before the turn, and the result again once it is let go, so that the user compares before deciding.
- The chat sends each message to Claude Code with your own subscription, shows each tool that it calls, and draws its steps on the canvas at once. Its answers show their lists, bold and code. Without a signed-in `claude`, it says how to install it.
- **Keep or undo a turn of the agent:** after a reply in which the agent changed the drawing, the chat says how many steps it made, with *Keep* and *Undo them*, which takes all of them back at once, as long as they are the newest steps, so that a step of the user in between stays.
- Align and distribute: the inspector has a row of icon buttons that line the selection up on its left, centre, right, top, middle or bottom edge, and that space three or more objects evenly. A group moves as one, so the panels of a box stay together. A single object lines up on the artboard. The chat does the same with `align_objects`.
- **Arrow keys in number fields:** in any field of a number, the arrow keys up and down step it by 1, with Shift by 10 and with Alt by 0.1, each step a change as if typed. A field that holds a formula stays as it is.
- With nothing selected, the inspector shows the artboard: its width and height in mm to type (a comma works), the sizes A4, A3 and 300 × 200 in the turn of the artboard, a button that turns it between portrait and landscape, and one that fits it around all objects with a margin of 5 mm. Each change is one step that undo takes back. A note says that the artboard is the material and the page of the export, and that the canvas around it has no end.
- **Bend a text:** the inspector of a text has a section "Biegen" (bend): straight, up along the top of a circle as a rainbow, or down along its bottom as a smile. A slider sets the angle that the text spans on its circle, which the canvas shows while it moves, with "Halbkreis" for a half circle of 180°; the radius of the circle is a field of its own. A text bent anew spans a half circle, and one that bends turns over with the other direction. The *Arc radius* field gives way to it.
- With two or more shapes selected, the context menu and the inspector unite, subtract, intersect or exclude them: they become one path in the place, the layer, the style and the name of the bottom one, as one step. Subtract takes the shapes above away from the bottom one.
- The inspector adds a contour at a distance around each selected shape, outside or inside, with round corners, as one step: for the cut line around a sticker, for a frame, or for an inset. It comes right above its shape, without a fill, in the colour of the stroke.
- A box with finger joints comes from the window too: the context menu of the canvas opens a sheet with its width, depth and height, the thickness of the material, the width of a finger, the kerf of the laser, outside sizes and a lid; Make adds its panels where the menu opened, as a group to cut, in one step.
- A box with finger joints keeps its numbers: with all its panels selected, the inspector shows its width, depth, height, thickness, finger and kerf, and the buttons Lid and Outside sizes. A change draws the panels again in a row. The chat changes them with the tool `update_box`.
- Break Apart: the context menu breaks a path of several parts, or a text, into one path for each part, a hole staying with the part around it, so that each letter or part can be moved, nested or engraved on its own.
- The window shows the canvas: CanvasKit draws the document on WebGL, its artboard in the middle and each visible layer from the bottom up, with the fills and strokes of rectangles, ellipses and paths in their transforms. A new window opens with a welcome drawing on the working area of a laser, and the panel of the chat waits beside it for the agent bridge. Text comes with the text tool.
- **Centre on an object:** an object can keep its centre on the centre of another, such as a text in the middle of a plaque or a hole in the middle of a panel, at a distance from it, and moves with it whenever it moves or changes its size. "Auf ein Objekt zentrieren" in the inspector, then a click on the other object, sets it; dragging the object keeps a new distance. The chat has `centre_on`.
- **Copy and send again in the chat:** each reply of the agent has a button that copies its text as it wrote it, and after a turn that failed or was stopped, *Send again* sends the last message once more, with its files and objects.
- **Files in the chat:** pictures, PDFs and text, such as a sketch, a drawing with its sizes or a list of parts, go with a message for reference, by the paperclip, a drop on the chat, or pasted into the field; they wait as chips above it, and Claude Code reads them. Up to ten files of 20 MB each.
- The chat combines shapes (`combine_shapes`: union, subtract, intersect, exclude) and draws contours at a distance (`add_contour`, outside or inside), naming the shapes by their ids or names, as the user does in the inspector. The window computes the geometry, and the step is the chat's in the history; without an open window the chat learns why it can't.
- **Groups and the selection in the chat:** a group of the tree goes into the chat as a reference as an object does, with its folder, and a right click on the canvas offers *Add to Chat as Reference* for what it selected, a group whose members are all selected as the group.
- **The chat in the project file:** the project file keeps its chat beside the document, each message with its files and objects, what the agent wrote and the tools it called, and the session of Claude Code to go on with; opening a project shows its chat again, a new project starts an empty one, and a copy after a crash keeps it too. A session that Claude Code no longer has, such as one from another computer, starts a new one.
- **Messages of several lines:** the field of the chat takes several lines: Enter sends, Shift+Enter starts a new line, and the field grows with its text.
- **Objects in the chat:** each object in the tree of the layers has a button that points to it in the chat, as a chip like that of a file with the icon of its kind; the message names the objects to the agent, by their names now.
- **Stop the agent:** while Claude Code works, the send button of the chat becomes a stop button, which ends its turn and the processes it started; what it did so far stays, each step to undo.
- **Previews of pictures in the chat:** a picture that goes with a message shows a small preview in its chip, before and after it was sent, and the project file keeps it with the chat.
- While Claude Code works, the chat says so: three dots pulse below the last message with "Claude Code is working…", until its answer is done, and a tool that is still running turns its dot into a small spinning ring. With reduced motion, the dots stand still.
- Copy and paste with other programs: Copy and Cut also put the selection onto the clipboard of the system as SVG in mm, which Inkscape and Illustrator paste. Paste takes the SVG or the picture that another program copied, or Promptline's own copy while the clipboard still holds it.
- A click on the swatch of the fill or the stroke in the inspector opens a picker of colours: none, a palette of greys and clear colours that stay apart for the processes of a machine, and "More colours…" with the picker of the system. A choice is one step that undo takes back, and the hex field still takes a colour by typing.
- **The constraints of a path at a glance:** the inspector of one path lists its constraints, such as "Side 1: horizontal" or "Point 3: pinned", each with a button that takes it off as a step.
- **Sides at an angle:** a side of a path keeps an angle in degrees to another side of the path, from the inspector (the field of the angle, then a click on the point of the other side) or from the chat (`constrain_side` with `angle` and `other`).
- **Kept sides on the canvas:** in point editing, the sides that constraints keep are drawn thicker in the accent colour.
- **Degrees of freedom:** in point editing, the constraints of a side say how many degrees of freedom the path keeps beside its place, or that they determine it fully, as the solver of FreeCAD counts them; `constrain_side` gives the chat the same number.
- **Constraints follow the points:** adding or deleting a point keeps the constraints on the sides they were on, and typing the place of a point keeps every constraint of the path too.
- **Sides that relate:** a side of a path keeps parallel, perpendicular or equal in length to another side of the path, from the inspector (the button, then a click on the point of the other side) or from the chat (`constrain_side` with `other`).
- **Constraints in the window:** in point editing, the side from the selected point to the next keeps horizontal, vertical or a length, and moving points keeps every constraint of the path.
- **Constraints from the chat:** `constrain_side` keeps a side of a path horizontal, vertical or of a length in mm, solved by planegcs, the solver of FreeCAD; the path keeps its constraints, and a side turns rather than shrinks when horizontal becomes vertical.
- A right click on the canvas opens a context menu of the system. On a selection it offers cut, copy, paste, duplicate, delete and the order of the objects in their layer (to the front, forward, backward, to the back); beside them, paste, select all, fit the artboard, the grid and snapping. Undo and redo are in both.
- The commands have their shortcuts: Ctrl+D duplicates, Ctrl+A selects all, Ctrl+] and Ctrl+[ move forward and backward, with Shift to the front and the back, and Ctrl+X, C and V cut, copy and paste (Cmd on macOS). A duplicate or a pasted copy lies 5 mm beside its original and becomes the selection.
- **Crop a picture:** the inspector of a picture crops it to a part that a drag over it frames, in its place, as one step; an engraved picture is engraved again from the part as it came. Escape ends cropping.
- Artboard presets for the machines of xTool: X1 (615 × 320 mm working area), O1 (330 × 420 mm print area on the standard baseplate) and C1 (its 12-inch mat, 304.8 × 304.8 mm). The chat's `set_artboard` names them too.
- The document of Promptline: layers of rectangles, ellipses, paths and texts, every length in millimetres, each layer and object with the process of the machine (cut, score, engrave as vector or raster, print and cut). Every change is an operation that the document checks and can undo, and undo and redo take each step of the user or of an agent as one.
- **Documents in tabs:** each document has a tab in the title bar, with a dot where it has changes and a cross that closes it; "+" or Ctrl+T opens a new one, Ctrl+W closes one, Ctrl+Tab goes to the next. A tab keeps its steps, its chat, its file, its view and its selection. New, Open and the sample project come in a tab of their own, unless the tab in front is new and untouched. The sample project is the first tab at the start, beside an empty one to work in. Closing the window asks about each tab with changes, and after a crash every tab with changes comes back.
- Smart guides while drawing: the corners of a new rectangle or ellipse line up with the edges and the middles of the other objects and of the artboard, as a move does.
- Draw rectangles and ellipses by hand: drag with the tool on the canvas, with Shift for a square or a circle and Alt from the centre. Escape cancels. Each shape goes onto the top layer that is not locked, snapped to a tenth of a mm, with the hairline that a laser cuts. The hand tool pans the view.
- Undo and redo in the title bar and with Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z (⌘Z and ⇧⌘Z on macOS) take back and redo the newest step, whether you or an agent made it.
- File > Export writes DXF besides SVG, for laser software that reads it, such as LightBurn: chosen in the save dialog, in mm as AutoCAD R12 writes it, each visible layer a layer of DXF under its name and in a colour of its process (red cuts, yellow scores, blue engraves), each shape a polyline whose curves are lines of a quarter of a mm at most. Pictures stay out, and the export says which.
- Import DXF: File > Import takes DXF files besides SVG and pictures. It reads lines, polylines with their arcs, circles, arcs, whole ellipses and splines, in mm from the units of the file. Each shape keeps the colour of its layer or its own as its outline colour, and the drawing moves to the top left corner. Text, hatches, blocks and the like are named in the warning afterwards.
- **Exact gap:** with two or more selected, the inspector spaces them side by side or one under another by a gap that you type, the first staying where it is, as the chat does with `align_objects` and a `gap`: parts laid out on the material at a known distance.
- **Export the selection:** the menu of a selection exports it alone, as SVG, DXF or PNG, such as a single part for xTool Studio.
- File > Export as SVG (Ctrl+E, ⌘E on macOS) writes the design for xTool Studio: the artboard as the page in mm, each visible layer as a group with its name and process, and each object with its colours, so that Studio puts each colour on a layer of its own. Text stays out until the text tool turns it into paths, and a message names what the file lacks. The chat can read the same SVG with the tool `export_svg`.
- The status bar checks the design for the machine at every change: a shield with the number of things to fix, red for errors, orange for warnings, green when everything is ready. Its list names what xTool Studio would get wrong: objects beyond the artboard, open paths to cut, shapes that lie on each other and would be cut twice, parts to cut smaller than 0.5 mm, text that the export can't take yet, layers without a process, and hidden layers. A click on a finding selects its objects, or shows the layers.
- The chat checks the same with the tool `check_document`, and can fix what it finds.
- The chat makes boxes with finger joints (`add_finger_box`): from the width, the depth and the height (inside or outside), the thickness of the material, about how wide a finger is, and the kerf of the laser, with or without a lid. The bottom, the four walls and the lid come as closed outlines to cut, in a row and as a group; their fingers fit the slots of their neighbours, every corner of the material belongs to one panel, and the outlines grow by half the kerf so that the joints sit tight.
- **Follow a circle:** an object can follow the way round a circle or an ellipse, at a share of the turn clockwise from the right, such as a hole that stays 5 mm inside the edge of a round lid when the lid gets bigger. Spread along it, copies sit at even angles, as for the holes of a bolt circle.
- **Follower fields:** the inspector of an object that follows a side of a path has a field for how far along the side it is, in percent, and one for how far across it, in mm; a number out of range is marked and refused.
- **Followers on the canvas:** a selected object that follows a side of a path has a mark on the canvas at the point of the side that it keeps its centre on, with the side and the share of its length, such as "S2 · 50 %".
- **Distance from the side:** an object that follows a side of a path can keep a distance across it, such as a hole 5 mm inside the edge of a panel; positive is inside a path drawn clockwise, as rectangles are. `follow_side` takes it as `offset`, and the inspector says it.
- **See where it goes:** while the side for "Follow a side" is chosen, the canvas marks the place on the side under the pointer where the object would go, with the side and the share of its length, before the click.
- **Follow a side of a rectangle:** an object can follow a side of a rectangle as well as of a path, such as a hole at the middle of the edge of a board drawn as a rectangle; it stays there when the rectangle gets wider or higher. The sides count clockwise from the top, by hand and with `follow_side`.
- **Slide a follower along its side:** an object that follows a side of a path and is dragged, nudged or moved by an agent slides along its side to the nearest place, at the distance across it where it was put, instead of going back where it was; one undo takes the move back.
- **Turn with the side:** an object that follows a side of a path can keep an angle to it, such as a slot that stays across the edge of a panel when the panel turns. The inspector has a field for it; empty keeps the object's own angle. `follow_side` takes it as `turn`, and turning the object by hand keeps its new angle to the side.
- **Follow a side from the window:** the inspector of an object has *Follow a side*, after which a click on a side of a path makes the object keep its centre there, where the click was along it; the inspector then says which side of which path it follows, with a button that lets it go. Escape gives up the choice.
- **Objects that follow a side:** an object keeps its centre on a point of a side of a path, such as a hole at the middle of a side of a panel, and moves with the side whenever the path moves or changes, in the same step, so that one undo takes both back; the chat sets and lets go of it with `follow_side`.
- **Font styles:** the list of the fonts offers every style of a family of this computer by its name, such as "Arial Bold" or "Arial Italic", each with the preview of the text; a loaded bold or italic file keeps its style in its name, and the chat names them the same way.
- Fonts: a text takes any font of this computer, or a font file that you load (TrueType, OpenType or WOFF), which the project keeps so the document stays whole. The inspector's font button lists the fonts of the document, Inter and those of the computer, each with a preview of the text in it.
- The parameters beside a field: every field that takes a formula, and every expression of a parameter, has a button that lists the parameters of the document with their values. A click puts one in where the cursor is; a field without a formula takes it as its formula.
- Promptline speaks German as well as English. Choose the language in the settings, or leave it to follow the system. Every text of the window changes at once: the tools and their tooltips, the panels, the inspector with decimal commas, the menus, the settings, the dialogs of the project, the title and the messages of the chat. The German texts follow the words of macOS and Windows, such as Zeichenfläche, Rückgängig and Speichern unter.
- Shapes fill with gradients: linear at an angle or radial from the middle, through two to sixteen colours over the box of the shape. The inspector edits them on a bar: a click on the bar adds a colour in the shade that is there, a drag moves a marker, a click on a marker selects it for its colour or its removal, and a button reverses the gradient. Each change is one step. The SVG export keeps them, and the chat sets them with `add_shape` and `update_object`.
- **Helpers:** an object can be a helper, "Hilfsobjekt" in the inspector, such as a circle that a text takes its radius from or a line to measure from. The canvas draws it as a thin purple line and the tree names it in purple; the project keeps it, but no export to SVG, DXF or PNG takes it, and neither the lengths of the cuts nor the check of the fabrication count it. The chat sets it with `update_object` and `helper`.
- Living hinge: the canvas' context menu, and the chat's `add_shape` with kind `hinge`, put the slits of a living hinge into an area. That's columns of slits, every other one half a period on, so plywood bends. The inspector changes its slit, bridge and spacing; resizing fills the new area instead of stretching the slits. A hinge is cut, and the fabrication check doesn't count its open lines as open cuts.
- **History:** a fourth panel lists every step, the newest at the top, with who made it: you or the chat by the name of its agent. A click on a step goes back to it, and one on a step above forward again; the steps undone stand paler until a new step drops them. A narrow sidebar shows its tabs by their icons.
- File > Import takes PNG and JPEG pictures besides SVG: a picture comes in on a new layer for raster engraving, named after the file, at its real size in mm from its density (96 dpi where it says none), from the corner of the artboard. The canvas draws it, the handles scale and turn it, the inspector shows its place, size and angle, and the project file and the SVG export keep it.
- File > Import SVG (Ctrl+I, ⌘I on macOS) brings the shapes of an SVG file onto a new layer named after it, as one step that undo takes back: rectangles, circles, ellipses, lines, polylines, polygons and paths, in their groups with their transforms, fills, strokes and widths, measured in mm from the size of the file and its viewBox (mm, cm, in, pt, pc, px at 96 per inch). Hidden elements and definitions stay out. Text, images and clones come later, and a message names what the file had of them.
- The inspector shows the exact values of the selection: the position, the size and the corners of a rectangle or an ellipse, the fill, the stroke and its width. Type a new value and press Enter or leave the field, and it becomes one step that undo takes back. Lengths take a point or a comma, and colours take `#rrggbb` (the `#` is optional) or nothing for none. A value that doesn't fit turns red and says why, and Escape puts the old value back. With several objects selected, X and Y move them together.
- **Join paths:** Ctrl+J (Cmd+J on macOS), or the context menu, joins open paths whose ends meet into one, and closes a path whose end meets its start, within 0.05 mm. The lines and arcs of a DXF drawing become an outline that the laser cuts in one go, and that a fill or a contour takes.
- **Keep the proportions:** a chain in the width field of the inspector keeps the proportions of the size: a width typed scales the height with it, and a height the width, for a shape, a picture, a path or several objects at once.
- **Kerf compensation:** a layer that cuts has a field for its kerf in mm in the panel of the layers, and the chat sets it with `update_layer`; the export of SVG and DXF moves each closed cut outline of the layer half the kerf outwards, its holes inwards, so that parts and holes come out at their sizes, while the document keeps them as drawn.
- **Menu of a layer:** a right click on a layer selects its objects, duplicates it with copies of its objects and groups right above it, or merges it into the layer below, its objects keeping the process of their layer.
- The panel of the layers shows, for each layer, an eye to hide or show it, a lock, its process to choose from a list, and a bin to delete it with its objects. A double click renames a layer, dragging a row moves the layer in the order, and the plus adds a new layer on top. Every change is one step that undo takes back.
- The chat can move a layer in the order (`move_layer`) and move objects from one layer to another (`move_objects`).
- **Constraints on the canvas:** while the points of a path are edited, the middle of each side that constraints keep says what they keep, as a drawing of CAD marks it (↔, ↕, a length in mm, ∥, ⊥, =, an angle, the other side by its number), and each pinned point shows a pin.
- Selection rectangle: a drag of the tool Select on the empty canvas selects every object that its rectangle touches, each group whole; with Shift, it adds them to the selection.
- **Crop from the chat:** `crop_picture` cuts a picture to a part of it in its own mm, in its place, as the inspector does.
- **Fonts from the chat:** the chat writes a text in any font, Inter, one that the document keeps or one of this computer, and changes the font of a text; `list_fonts` names them. Other words keep the font of the text instead of falling back to Inter.
- **Guides and lengths from the chat:** `set_guides` places the guides of the rulers, `get_document` lists them, and `check_document` tells the length of the paths by process.
- **Join and break apart from the chat:** the chat joins paths whose ends meet (`join_paths`), such as the lines of a DXF drawing, and breaks a path or a text of several parts apart (`break_apart`), as the menu does.
- **Pictures from the chat:** the chat engraves a picture in raster (`engrave_picture`: grey, Floyd–Steinberg, Atkinson, ordered or a threshold), and its contour around a picture follows what the picture shows, as the inspector does it, so that "a sticker with a cut line 2 mm around" works by chat.
- **Round corners from the chat:** `round_corners` rounds the sharp corners of paths by a radius, as the inspector does.
- Agents draw in Promptline over MCP: while it is open, the app serves its tools at `http://127.0.0.1:47321/mcp`, for a client with a token of its own. The tools read the document, add rectangles, ellipses and paths in mm, change and remove objects, add and change layers with their process, set the artboard, and undo and redo. Every call is a step of the history with the name of its client, and the window draws it at once. During development, `PROMPTLINE_MCP_TOKEN` names the token of a client such as Claude Code, as `docs/mcp.md` shows.
- The tool Measure (M): a drag shows the distance and the angle between two points in the status bar, on the grid while snapping is on, without changing the document.
- **Nesting with turns:** nesting may turn a part a quarter where that leaves less material over, with *Nest, turning parts* in the inspector or `nest_objects` with `turn`; plain nesting keeps every part as it is, for the grain of wood.
- Nesting: the inspector's button *Nest on the artboard* packs the selected parts onto the artboard, the material, from the top left corner with a gap of 2 mm, the tallest first, so little material is left over. A group moves as one; if it is the only one, as the panels of a box are, its parts are nested. Parts that don't fit stay where they are. The chat nests with `nest_objects`.
- Locked objects: the lock in the row of an object in the tree, or the chat's `update_object`, locks it. The canvas then leaves it alone: no click selects it, Select All leaves it out, and moving and transforming leave it as it is.
- The panel of the layers lists the objects of each layer below it, the top first, with the icon of their kind and their name, and each group as a folder that folds. A click selects an object, or a whole group, and Shift adds to the selection; a double click renames an object or a group; dragging an object moves it above another, into the other's group, or onto a layer.
- Groups: Ctrl+G (⌘G) groups the selection on the layer of its top object, Shift+Ctrl+G takes it apart, both also in the context menu. A click on the canvas selects a group as one; the tree reaches each member. The SVG export keeps groups as groups with their names.
- Names are aliases: no two objects or groups share one, and the chat calls objects by their id or their name, groups them with `group_objects` and takes groups apart with `ungroup`.
- **Open in xTool Studio:** a button in the title bar, and the menu File, put the drawing straight into a new tab of xTool Studio, with the X1 as its machine where the artboard is that of the X1. Each object goes as a path in its place in mm, with its colour and, for cut, score and vector engraving, its process; the helpers stay behind, and the cuts of a layer with a kerf are made up for. Promptline writes a project of xTool Studio (.xs) into a temporary folder of its own, which only the user may read, and opens it with xTool Studio, which it finds where its installer puts it on Windows and macOS. Pictures don't go along yet: Promptline says which.
- **Open Recent:** the menu File lists the last ten projects opened or saved, with their folder where two share a name, and Clear Menu. A project that is gone says so and leaves the list.
- Outline stroke: the inspector's button, and the chat's `outline_stroke`, turn the stroke of a shape into the area that it covers, filled in the colour of the stroke, as a laser cuts or engraves a line of a width.
- **Outline view:** a button of the status bar, or the menu of the canvas, shows every shape only as the hairline of its outline, without fills or widths of strokes, and pictures as their frames: the paths that the laser follows, at a glance.
- Parameters, as decision 0040 decides: below the artboard, the inspector lists named parameters, each a number or a formula of others, with its value, and adds and removes them. Every field of a number in the inspector takes a formula with =, such as =width/2 - kerf: the object keeps the formula, the field shows it, and a change of a parameter computes every field that names it again, as one step that undo takes back. A plain number takes the place of a formula. A loop among the parameters is refused with its chain.
- The chat sets parameters with `set_parameter`, and formulas of fields with `update_object`, so that a request such as "make it for 4 mm plywood" changes one parameter.
- Parametric shapes, as decision 0040 decides: a polygon of n corners and a star of n points keep the numbers they come from. The context menu of the canvas puts one where the pointer is, the chat adds them with `add_shape`, and the inspector shows and changes their corners or points and their radii, which draw the outline again. Scaled the same both ways they keep their shape with larger radii; distorted, or with points moved by hand, they become plain paths.
- Paste in Place (Shift+Ctrl+V, Shift+Cmd+V on macOS, and in the context menu): pastes what Promptline copied right where it was, as parts that must stay aligned on the material want it.
- **Copy Style, Paste Style:** the context menu copies the fill, the gradient, the stroke and the process of an object and gives them to the selection as one step; a picture takes the process alone.
- **Length of the paths:** the inspector shows how long the paths are that the machine follows, by process (cut, score, engrave, print and cut): of the selection, or of the whole document when nothing is selected, without the gaps of holding tabs. With the speed in xTool Studio, it tells how long a job takes.
- The pen draws paths: a click sets a corner, a drag sets a smooth point and pulls its handles, a click on the first point closes the path, and Enter, Escape, a double click or another tool ends an open one. Shift keeps a point on 0, 45 or 90 degrees, points snap to the grid, and Backspace takes back the last point. The path goes onto the top layer that is not locked, with the hairline that a laser cuts, as one step.
- **See what a click takes:** while a side, a curve or another object is chosen ("An eine Seite heften", "Auf ein Objekt zentrieren", "An Kurve", "Radius übernehmen"), the object under the pointer that the click would take is outlined in the accent colour, and only one that fits: for a radius, a circle, an ellipse or a curved path.
- **Pin a point:** in point editing, *Pin* holds the selected point where it is, an end of an open part too, and the other points move around it to keep every constraint; with a pin, the degrees of freedom count the place of the path too. The chat pins with `constrain_side` and the kind `pin`.
- **Constraints that hold:** a solution in which a constraint doesn't hold, as the solver gives one where both points of a side are held, counts as a contradiction instead of a step.
- Export as PNG: with a name that ends in .png, the export writes the artboard as a picture at 300 dpi, as CanvasKit draws it, for raster engraving and for print-and-cut.
- Points of a shape are editable: a double click on it, Enter, or Edit Points in its context menu shows them; a rectangle or an ellipse becomes a path of the same outline first. A drag moves a point with its handles, or a handle, whose other one stays mirrored in direction unless Alt is held. A double click on a point makes a corner a curve, with handles along its neighbours, or a curve a corner; a double click on a segment adds a point there without changing the shape. Delete takes the selected point away, and Escape or a click beside the path ends the editing. The inspector shows the place of the selected point in mm, which a value typed moves it to. Each change is one step.
- Paths read from SVG keep their quadratic curves and arcs as cubic curves of the same shape when their points are edited.
- **Snapping to points:** while snapping is on, the pointer catches a corner, a point of a path or the middle of another object within six pixels, before the grid, marked by a small square: for the pen, new shapes, the tool Measure and the points of a path.
- **The agent sees the canvas:** the chat tool `render_preview` gives the agent a picture of the artboard as the window draws it, or of some objects alone, so that it checks what it drew.
- **The model of the chat:** the settings of the chat choose the model of Claude Code, Opus, Sonnet or Haiku, or its own default.
- Save, open and start projects. A project is a `.promptline` file, a zip with the document as JSON, and opening it checks every part of it. The title bar shows the name of the project and "Edited" while it has changes; macOS marks the window and its file too. Before a window closes or another document replaces one with changes, Promptline asks whether to save them. The menu File opens from the folder button of the title bar and from the menu bar on macOS. On Windows and Linux, Ctrl+N, Ctrl+O, Ctrl+S and Ctrl+Shift+S run it too.
- **QR codes:** the chat adds a QR code of a text, such as a web address, as a filled path of its modules in a size in mm and a level of correction (`add_qr_code`), ready to engrave; umlauts and emoji are encoded as UTF-8.
- **QR code sheet:** the menu of the canvas offers QR Code…, a sheet for the text, the size and the correction, whose code comes where the menu opened, ready to engrave.
- Adjustments for raster engraving: an engraved picture takes a brightness and a contrast from -100 to 100 and a gamma from 0.1 to 10 before its dots are made, a threshold for the mode Threshold, and Invert for dark materials that the laser lightens.
- Raster engraving of pictures: with a picture selected, the inspector engraves it in grey, at a threshold, by Floyd–Steinberg, by Atkinson, or in an ordered pattern, at 10 dots per mm, the resolution of the laser. The canvas and the export show the engraving. *Original* brings back the picture as it came, which the project keeps beside it.
- **Recovery after a crash:** while a project has changes that aren't saved, Promptline keeps a copy of it every two minutes in your user data. After a crash or a power cut, the next start offers to restore it, without a file, for you to save where you want. A project saved, or closed as you chose, leaves no copy.
- Repeat: the inspector's section Repeat copies the selection into a grid of columns and rows with a gap between the copies, or turns copies around a circle whose centre lies the radius below the selection. Each copy of a group is a group of its own. Copies keep the formulas of their size, not those of their place. The chat does the same with `repeat_objects`.
- The sidebar can be resized: drag its left edge (or press the arrow keys on it) to make the chat, the layers and the inspector wider or narrower; a double click brings back 320 pixels. The settings keep the width. Names and titles wrap instead of being cut off, and the inspector shows more fields to a row when it is wider.
- **Round corners:** the inspector of a path rounds its sharp corners by a radius in mm, each corner where two straight sides meet becoming an arc, smaller where the sides are short; corners at curves and the ends of open paths stay.
- **Guides from the rulers:** a drag out of the top ruler places a horizontal guide, out of the left ruler a vertical one; the selection tool moves a guide, and a guide dragged back onto its ruler goes away. Guides land on the grid while snapping is on, moves and new shapes snap to them, the project keeps them, and the menu of the canvas clears them.
- **Select Same:** the context menu of a selection selects every object with the same colors of fill and stroke as the first one, or with the same process, such as all that the laser cuts, on the layers that a click reaches.
- The select tool picks the top object under the pointer: a filled shape anywhere inside, an outline within 4 pixels. Shift adds to or takes from the selection, and Escape empties it. A drag moves the selection, the arrow keys nudge it by 1 mm (10 mm with Shift), and Delete removes it, each as one step that undo takes back. Locked and hidden layers stay out of reach. A new shape becomes the selection.
- Settings of the app, behind the gear of the title bar, Ctrl+, on Windows and Linux, or Settings… in the menu of the app on macOS. They set the appearance (system, light or dark), whether the canvas starts with the grid, its spacing and snapping, how far the arrow keys move with and without Shift, how far duplicates and pasted copies lie beside their original, the command that starts Claude Code, the port of the MCP server, and whether the app looks for updates. Each change takes effect at once, but the port waits for a restart. A value that a setting doesn't take says why. The settings are kept in the data of the user, readable by the user alone.
- **Keyboard shortcuts:** F1, or ? outside a field, shows every shortcut of the window by what it does, in groups, with the keys of the system: ⌘ ⌥ ⇧ on macOS, Ctrl, Alt and Shift elsewhere.
- **Size beside the pointer:** while a shape is drawn or scaled, a tag beside the pointer shows its width × height in mm, and while a selection moves, how far it goes, to a tenth of a mm.
- Smart guides: while the selection moves, its edges and middle snap to those of the other visible objects and of the artboard within six pixels, and pink lines show what lines up. They follow the snap button of the status bar. Where a guide snaps, the selection moves exactly, not to the tenth of a mm.
- **Smoother tracing:** a traced picture and the contour of a sticker go on in curves where the outline turns gently, instead of short straight steps, and keep their corners; logos and drawings come out clean to cut.
- **Spread along a side:** an object that follows a side can be spread along it with copies of it, as many as its count says, evenly, such as a row of holes along the edge of a panel; each copy follows the side, so that the row keeps its spacing when the side changes. The inspector has a count and a button for it, and the chat has `spread_along_side`.
- Sticker contours: the contour of a picture follows what it shows rather than its rectangle. Its outline is traced from its pixels (what isn't clear, or in a picture without clear pixels what isn't white), and the contour lies outside or inside at the distance of the field, to print and cut.
- **More of the tabs:** a tab is dragged to another place in the row; its right click closes it, closes the others, or copies it as a new document; Ctrl+Shift+T (⇧⌘T on macOS) brings back the tabs closed last, up to ten, as they were.
- Holding tabs: a rectangle, an ellipse or a path takes a number of tabs and their width in the inspector, or from the chat's `update_object`. They're gaps spread evenly along the cut of its closed outlines, which keep the part in the material. The canvas, the SVG and the DXF show the outline with its gaps.
- The canvas looks like a technical drawing. An mm grid lies on the artboard and follows the zoom in decades (0.1, 1, 10 or 100 mm), its fine lines fading in and a stronger line every tenth. Rulers in mm run along the top and the left, their zero at the corner of the artboard, and they mark the pointer. Together with the title bar they frame the canvas.
- A status bar shows where the pointer is on the artboard in mm and the zoom in percent of the real size. It shows or hides the grid, sets its spacing (by the zoom, or 0.1 to 10 mm), and turns snapping on or off: drawing and moving snap to the grid by default.
- **Text along a curve:** a text can run along another path, rectangle or circle, such as the name around a round badge, and follows it whenever it moves or changes its shape. "An Kurve" in the section "Biegen" of the inspector, then a click on the curve, sets it, the middle of the text where the curve was clicked; fields set where along the curve the middle is and how far above it the letters stand, and "Umdrehen" lets the text read from the left along the bottom of a circle. Dragging the text slides it along the curve. The chat has `text_along`.
- Text on an arc: a text takes the radius of a circle that it runs along, its middle at the top, or at the bottom for a radius below 0, as round coasters and badges want it. In the inspector as *Arc radius*, and from the chat's `add_text` and `update_object` as `arc`.
- Text layout: a text takes a letter spacing in mm, a line height, and the side its lines line up on (left, centre or right), in the inspector and from the chat's `add_text` and `update_object`.
- **Take the radius of another object:** a bent text can take its radius from a circle, an ellipse or a curved path where it stands, and bends anew whenever that radius changes, such as a text whose arc matches the edge of a round coaster. "Radius übernehmen" in the section "Biegen", then a click on the object, sets it; "Plus" adds a distance, and up or down choose the side of the circle. The chat has `text_radius_from`.
- The text tool writes: a click puts a text where it is, and the inspector takes its words at once, selected to type over, and its size in mm. Promptline brings its font, Inter, and keeps the outline of each text, so that the canvas draws it, the handles and the inspector move, scale and turn it, booleans and contours take it in, and the SVG export writes it as a path, as xTool Studio needs it. The title of the welcome document shows now.
- The chat writes texts with `add_text`, and changes their words or their size with `update_object`.
- **Tracing in colours:** a picture traced in up to 16 colours, one filled path of each colour but the paper white, from the inspector of a picture (*Trace in colours*, six colours) or from the chat (`trace_picture` with `colors`), for a color cutter or for engraving each colour as its own layer.
- **Trace a picture:** the inspector of a picture, or the chat (`trace_picture`), traces its dark shapes, below its threshold (128 unless the picture or the chat gives one), into a drawing right above it: filled paths with their holes, ready to cut or engrave as vectors, at 10 dots per mm, specks left out.
- The selection has a frame with eight handles: a drag at a corner or an edge scales it from the opposite side, with Shift the same both ways, with Alt from its middle, on the grid while snapping is on. The circle above the frame turns it about its middle, with Shift by 15 degrees. The cursor shows what a drag does.
- A new size goes into the shapes themselves: a rectangle gets its width and height, an ellipse its radii, a path its points. So a line to cut keeps the width of its stroke at every size.
- The inspector shows the angle of an object, and the width and height of a path or of several objects, which scale them when typed.
- The context menu flips the selection horizontally or vertically.
- **Free a side:** a button of a constraint that a side keeps takes it off again, unless its length or angle was changed, which it keeps in its place; the chat frees sides with `unconstrain_side`.
- The window opens maximized the first time, and afterwards as you left it: in its size and place, on its display, or maximized. A place on a display that is gone opens it maximized again. F11 switches full screen on and off, and on macOS the menu View with Ctrl+Cmd+F.
- The middle button of the mouse pans the canvas with every tool, as in the programs of drawing and of CAD.
- The window follows Apple's Human Interface Guidelines on every system: the canvas fills it, and a title bar of its own, the tools at the left and a sidebar with the chat, the layers and the inspector float above it in a translucent material that turns solid with *Reduce Transparency*. The tools answer to their keys (V, P, R, E, T, H), the wheel pans and Ctrl with the wheel or a pinch zooms about the pointer, and the artboard fits into the part that the controls leave free. Light and dark follow the system, with its accent colour, and the icons are those of Lucide, the same on every system.
- **xTool Studio for the O1 and the C1:** "In xTool Studio öffnen" writes the project for the machine whose working area the artboard has: the C1 cuts with its knife what Promptline cuts, presses a line where it scores and prints with ink what it engraves; the O1 prints what Promptline engraves or scores.
- **Actual size:** Shift+0 zooms to 100 %, the real size on the screen, beside Shift+1 for the artboard and Shift+2 for the selection; the context menu of the canvas offers it too.
- **Zoom to the selection:** Shift+2 zooms so that the selection fills the canvas, and Shift+1 fits the artboard again, on every keyboard layout. The context menu of a selection offers it too.

### Changes

- **One slider for the bend:** the section "Biegen" has one slider from −360° to +360° with straight in its middle: to the right the text bends up, to the left down, and let go near the middle it goes straight. The angle beside it is a field to type into, and the arrow keys step it. The buttons "Gerade", "Nach oben", "Nach unten" and "Halbkreis" give way to it; a text that takes a radius has "Nach unten" beside its distance.
- **Motion:** the highlight of the sidebar's tabs slides, its panels come in from the side, groups of the inspector unfold, a new selection fades into the inspector, zooming and fitting glide, new tabs, steps of the history and messages of the chat come in, menus, sheets and the hint while choosing pop in, and the sidebar slides in and out; none of it where the system asks for less motion.
- **Tests in a folder of their own:** the end-to-end test keeps the data of the app, its settings, window and copy after a crash, in a folder of its run through `PROMPTLINE_USER_DATA`, so that it leaves the user's own Promptline alone, even while it is open.
- **Faster with large drawings:** the canvas keeps the paths it parsed and the outlines with holding tabs while they stay the same, rather than reading them again at each frame; panning the sample project takes about a quarter of the time per frame it took.
- **Parametric design:** a new page of the website shows parameters and formulas, the constraints of a path and objects that follow a side, by hand and for the agents.
- **A radius needs a curve:** "Radius übernehmen" takes the radius of a circle, an ellipse or a path with curves; a star or a polygon of straight sides has none.
- **An empty start:** Promptline starts with an empty artboard and a layer to cut and one to engrave, in the language of the window.
- **The sample project:** "Beispielprojekt öffnen" in the menu File opens the sample project as a copy: a plaque ornamented from edge to edge with leaves, berries, stars, blossoms and tendrils, the grain of wood scored around them, and "Promptline" large in a cartouche, with words along a helper curve and bent with its radius, a gradient engraved in greys, holding tabs and holes to hang it. The build writes it from its source, src/main/sample.ts.
- **Parameters as you type:** the buttons beside the fields are gone; typing "=" or a name in a formula lists the parameters whose names fit, ↑ and ↓ go through them, Enter or Tab puts one in.
- **Groups that fold away:** "Biegen", "Erzeugen" (Versatz, Ecken abrunden, Wiederholen, Kontur in Fläche), "Verknüpfen" and "Laser" (Hilfsobjekt, Haltestege, Länge der Wege) fold away as on macOS, closed at first and open as they were left; a closed group with something set shows a dot.
- **Icons for the shapes and the lines:** "Vereinen", "Subtrahieren", "Schnittmenge" and "Ausschließen" are icons under "Kombinieren", the sides of the lines of a text icons under "Zeilen", each with its name as its tooltip.
- **Nesting with one button:** "Auf der Arbeitsfläche verschachteln" nests, and the checkbox "Teile drehen" beside it says whether parts may turn.
- **Linking in its own section:** "Verknüpfen" holds "An eine Seite heften" and "Auf ein Objekt zentrieren", with their icons.
- **What a click takes:** while a side, a curve or an object is chosen, a bar above the canvas says what to click, with "Abbrechen"; Escape gives up the choice and keeps the selection.
- **Titles and pairs:** the buttons that align say what they line up on, the font's label sits inside its field, and X always stands beside Y.
- **A gradient from the fill:** the picker of the fill begins with "Farbe", "Linear" and "Radial"; the editor of the gradient shows only where the fill is one.
- **"+" in the tools:** a menu adds a polygon, a star, a living hinge, a finger-jointed box, a QR code, or imports a picture.
- **One menu on Windows and Linux:** the button at the left of the title bar opens the whole menu: the file, the settings, the keyboard shortcuts and quitting.
- **The shortcuts of the fields:** the sheet of F1 tells of ↑ and ↓ in a number, "=" for a formula, Enter, and Escape while choosing.
- **Every value shows:** a field keeps room for its value, and a long label ends in "…" with its whole name as its tooltip; "Wiederholen" shows its distance and radius again.
- **Enter, Tab and undo:** Enter in a field of the inspector takes the value and leaves the field, so that the next Ctrl+Z undoes it in the drawing; Tab goes from field to field, past the small buttons beside them.
- **The inspector shows up:** a selection on the canvas switches from the layers or the history to the inspector; while the chat is open, it stays, and the tab of the inspector is marked with a dot. The open tab shows its name, and from a sidebar of 440 px on all tabs do.
- **Clear words:** "Versatz" for the contour at a distance, "Als Gitter" and "Im Kreis" for repeating, "Rastergravur" for the process, "Seiten" for a polygon, "Eckenradius", "Länge halten" and "Winkel halten", "Position" and "Abstand" for a follower, "Arbeitsfläche einpassen".
- **Names in the language of the window:** new shapes are named "Rechteck 1", "Ellipse 2" or "Pfad 3", and the welcome drawing has German names in German, also after the language changes while it is untouched.
- **Helper as a checkbox:** "Hilfsobjekt" is a checkbox, its meaning its tooltip; the history reads from the left.

### Changed

- The menu item is called Export… now, as it writes SVG or DXF.
- The styles of the buttons on hover, in focus and when disabled weigh no more than a plain button rule, so that the rules of the title bar, the tools and the panels after them apply without a fight of specificity, as the newest version of Biome checks.
- Everything in Promptline becomes parametric, as in a program of CAD: parameters of the document, formulas in every field of a number, parametric shapes, and geometric constraints that a solver keeps true, which the agents set as well (decision 0040). The concept puts parameters and formulas into the first release, and shows the canvas as a technical drawing.
- The question whether to save changes, and the message why a file failed, appear as a sheet in the window, in the look of Promptline, instead of a message box of Windows. Escape answers Cancel and Enter answers Save. The message box of the system only stands in where the window can't show the sheet.
- Promptline brings two new packages: opentype.js (MIT), which reads the outlines of the glyphs, and Inter from Fontsource (SIL Open Font License 1.1), the font.

### Bug fixes

- **Canvas without working WebGL:** where the system loses or refuses WebGL while the canvas sets it up, as in some virtual machines, the canvas no longer fails to start with an error such as "Cannot read properties of null (reading 'putImageData')"; it draws in software on a layer above the canvas, as it does when the system takes WebGL away later.
- **Errors in the chat:** a message of the chat that says what went wrong stays in the chat, below the message it answers, rather than float in the middle of the window over the drawing, as the notice of a page that didn't start does.
- **Long words in the chat:** a message breaks a path or a command without spaces rather than run over what follows it.
- **Long names of files in the chat:** a chip shortens a long name with an ellipsis rather than widen the chat, and keeps its button that takes it off.
- **The bar of a gradient while a marker moves:** its colours follow the marker under the pointer, as the shape on the canvas does, rather than wait until it is let go.
- **History in German:** the list of the history names its steps in German where the window is in German, such as „Title um 67.19° drehen“ or „Text an eine Kurve setzen“, with the names of the objects and the numbers in them; the steps keep their English names in the project and for the agents.
- **Inspector with formulas:** an object with a formula in one of its fields showed neither the side that it follows nor the constraints of its path in the inspector; it shows both now.

### Fixed

- The canvas keeps one drawing context of WebGL and one surface for every drawing, until the window changes its size. Before, each drawing made a new context of Skia and never released it, until the system took WebGL away from the canvas; on Linux without a GPU that happened during a single drag, and the canvas stopped. Whether WebGL works is tried once on a canvas of its own, so that a computer without it draws in software from the start, and a context that the system takes away is made anew once it gives it back.
- On a computer without WebGL, such as a virtual machine, a remote desktop or a broken driver of the graphics card, the canvas draws in software instead of staying empty. A canvas that can't start at all says why in the window.
- When the system takes WebGL away from the canvas for a moment, such as when its GPU resets, the canvas waits until it is back and then draws again, instead of failing on the lost context. The lists of the window follow every change of the document meanwhile.
- The canvas tries WebGL on itself only, without a test canvas beside it, which on Linux without a GPU could take the one context of WebGL that the canvas then lacked. Where the system gives the canvas none, it draws in software.
- Where the system takes WebGL away from the canvas and doesn't give it back, such as after its GPU reset or on Linux without a GPU, the canvas no longer waits for it: it draws on in software at once, on a layer above it that lets the pointer through, instead of staying empty.
- The icons sit in the middle of their buttons, the arrow of the chat among them, which the padding of the browser moved off it.
- The lists of the dropdowns are dark with light text in the dark appearance, in the status bar, the settings and the panel of the layers, instead of light grey with light text.
- Duplicate and Paste of a whole group make a group of their own: before, the copies joined the group of the originals, so a copied box became one box with ten panels. A group's numbers of a box come with it. Copies of only some of a group, or of a group that is gone by the time of the paste, come loose instead of being refused.
- Escape closes the list of the parameters beside a field alone, instead of also clearing the selection.
- The names in the panel of the layers show in full again: each layer has two lines, its name with the number of its objects above, and its process as a chip below, and the bin shows where the pointer is.
- The outlines that the laser cuts or scores lie over every fill on the canvas, whatever the order of the layers, so that a filled shape on a layer above never hides a line that the machine will cut.
- A second Promptline, or a start while another program has the port of the MCP server, no longer stops with an error: the MCP server takes a free port then, which the chat of that window reaches, and a server that can't start at all leaves the app running while the chat says why.
