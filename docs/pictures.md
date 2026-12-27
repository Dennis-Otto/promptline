---
description: "Pictures in Promptline: cut out a subject, draw a photo as lines, read its text, vectorize it, prepare it for raster engraving, make depth maps and layers, and have new pictures made by ChatGPT, OpenAI, Google or OpenRouter."
---

# Pictures

A photo, a sketch or a logo is often where a design starts. This page says how you bring a picture in, what Promptline makes of it for the laser, and how the chat makes new ones.

- **Bring one in.** Drop it onto the canvas, paste it, choose *Import…* in the menu, or send it in the chat. PNG, JPEG and WebP work.
- **Work on it.** Select it: the inspector shows the few buttons that a picture needs most, and *More…* the rest. The context menu of a right click has *Remove Background*, *Cut Out the Object Here*, *Recognize Text*, *Make Depth Map* and *Compare Raster Methods…*.
- **Or ask for it.** A short, clear request about one picture, such as *remove the background*, *as a line drawing*, *make a depth map*, *read the text* or *turn it into vectors, 290 mm wide*, runs at once on your computer, without the agent and its quota. The picture may lie on the drawing, or come with the message. Anything longer goes to the agent.

## What runs on your computer

These models work in Promptline itself. No picture leaves your computer, and none of them costs anything. Promptline downloads each one once, at its first use, never before, and keeps it only where its checksum is the one it expects. The bar above the canvas shows the download and the work.

| For | Model | Download |
| --- | --- | ---: |
| The subject of a photo | [ISNet](https://github.com/xuebinqin/DIS) | 179 MB |
| One object of several | [SAM](https://github.com/facebookresearch/segment-anything), as [SlimSAM](https://github.com/czg1225/SlimSAM) | 40 MB |
| A line drawing | [Informative Drawings](https://github.com/carolineec/informative-drawings) | 17 MB |
| The text of a picture | [Tesseract](https://github.com/tesseract-ocr/tesseract), as [Tesseract.js](https://github.com/naptha/tesseract.js) | 4 MB |
| A depth map | [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) | 27 MB |
| A larger, sharp picture | Real-ESRGAN | 2.5 MB |
| A 3D model, for a crystal or papercraft | [TripoSR](https://github.com/VAST-AI-Research/TripoSR) | 485 MB |

What you say to the chat is written down here in the same way, by Whisper ([dictate a message](check-and-chat.md#dictate-a-message)).

The models use the graphics card where they can, and the processor otherwise, which takes longer.

What one of them made, the next takes as it is. A picture whose background is clear already keeps it: *Remove Background* cuts nothing out again, the silhouette of *Vectorize* comes from its own clear pixels, and the 3D model, the line drawing, the sticker and the papercraft start from it. [Decision 0640](decisions/0640-what-runs-here-comes-before-a-model-that-the-user-pays-for.md) says why these come before a model that you pay for.

## Cut something out

- ***Remove Background*** makes the background clear. A plain one goes at once, white or any colour that its edge shares, from the edges inwards, so that the inside of a letter stays. The subject of any other picture, as of a photo, is cut out by ISNet, its edge soft, in a second on the graphics card.
- ***Cut Out the Object Here*** keeps only the object under the pointer, such as one cup of a table or one person of a group, and makes the rest clear. It takes a few seconds. The chat can ask for the whole object, a part of it or a detail.
- ***Crop*** keeps a rectangle that you drag.
- **Onto a part.** The chat lays a picture onto a part of your design and cuts it to the part's outline, in its holes too, with `put_picture_on_part`, so that the laser burns nothing outside it.

**What you see is what counts.** The empty rim round what is left goes too, and the motif stays exactly where it was. So *100 mm wide* is the width of the motif, *centred* its middle, and it takes no more room on the plate than it needs. The same goes for a logo or a cut-out with a clear background that you import or that the chat places; the chat can leave the rim where you want it. Promptline keeps the frame by itself where it means something: round a cup, for a depth map, for prints of the O1 on top of each other, for a picture cut to a part, and where something else goes by the picture, such as a hole that stays in its middle.

In the chat these are `remove_background` and `cut_out_object`. A picture of few pixels can be made up to four times larger first.

## Cover a whole area

*Print this photo over the whole canvas* lays the picture onto the piece of material that the photo of the bed found, from edge to edge. It also covers a plate, a shape or a box in mm. The picture keeps its proportions, and what reaches beyond is cut off, half at each end unless you say otherwise; the chat says how much went at which end.

If it cuts off the wrong end, say so: *cut it at the top, not at the bottom*. A picture from the chat is laid anew from its file, at the same place, in one step. To crop by hand, use *Crop* in the inspector and drag over the part that stays.

## Make lines of it

- **From the chat, with one click.** Attach a picture, and the buttons over the field offer *Turn into vectors* and *Vectors for cutting*. The new pictures of the chat have the same button under them, as has each picture that you open large. Promptline lays the picture onto the drawing and traces it in a second or two, here on the computer.
- **Vectorize.** *Vectorize for the Laser…* turns the shapes of a picture into filled outlines to engrave, into lines to cut, or into the middle lines of its strokes to score. *Prepare with AI* first makes it a line drawing or a silhouette, here on the computer, and only where that model can't come by the picture model of the chat.
- **True to the picture.** The edges are found between the pixels, by how dark each one is, so that a drawing of a few hundred pixels comes out smooth. A sign, a silhouette or a letter of one colour on a clear or plain background is traced as the whole shape, also where it is light, such as wood; anything else by what is dark. *Trace* in the sheet takes the other way.
- **Circles and straight lines are exact.** A round edge becomes a true circle and a straight one a true line, also where the picture shows a ring a little oval, as those of a picture model often are: the ring then has one width all round, with its holes where they were. Letters and leaves keep their own curves. *Make Circles and Lines Exact* in the menu of the paths does it for any path, and *Round Corners* rounds the corners between curves too, such as only the inner tips of a lettering.
- **You see it first.** The sheet shows the drawing over the picture as it will be, and how many shapes it has; it follows each change. *Dark below* starts halfway between the ink and the paper of the picture itself, so that a faint pencil sketch and a sheet photographed in the light of a room come out as they are; the slider takes another grey, and *Automatic* brings the first back.
- **A scan or a photo with grain.** *Leave out specks up to (mm²)* drops the small shapes and holes that a laser would burn as dots, one after the other. Above 2,000 shapes, the sheet and the chat say what helps. Middle lines leave out the hairs and the pinholes of a rough stroke by themselves, and are straight and sharp where the pen was.
- **Line drawing.** The chat draws a photo again as clean black lines on white with `draw_as_lines`, as for engraving it as a drawing or for a colouring page.
- **Trace.** *Trace* under *More… → Picture* turns the dark shapes into paths. *Trace in colours* opens the sheet of *Vectorize* with the result *In colours*: each colour gets a drawing of its own, 2 to 16 of them with the paper, which stays out. The sheet shows them over the picture and names each, so that you see where two shades should be one before anything is cut; specks stay out as above. The soft edges of a logo belong to the colours beside them, so that no edge is cut twice, and the paper stays out, also where a photo shows it grey. In the chat, `trace_picture` takes `colors` and `specks`.

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/trace-colours.dark.png">
    <img src="images/screenshots/trace-colours.png" alt="The sheet Vectorize for the Laser with a badge of mountains in four colours, each named by a swatch below it, and the slider for how many." width="1280">
  </picture>

- **Few pixels.** A small picture is traced at its own pixels made up to four times larger, so that its edges run between them: a circle comes out as a true circle, and curves come without steps. Where steps are left, the chat says so.
- **Smooth.** *Smooth Paths* in the context menu of paths makes steps and jagged lines smooth curves, arcs and circles within a tolerance. Corners stay corners, and a part that would stray farther than the tolerance, a small one, and teeth or battlements stay as they are.

## Another name in a design

A sign with a family's name, made by a picture model and traced to one outline, is a design of its own: its lettering is drawn, joined to a ring or a bar, and no font writes it. Promptline changes the name in it and keeps the rest.

1. **Mark the name once.** Select the design, one path, and choose *Name in the Design…* in its context menu. Drag a frame round the name, with room above and below for tall letters, and type what stands there now. In the chat, `mark_name` does it.
2. **Change it.** Type another name in the same sheet, or write *Ändere den Namen in Muster* to the chat. The picture model draws it into the frame, two pictures unless you ask for more, in the look, the slant and the thickness of the old one.
3. **It goes in by itself.** Each picture is laid into the frame alone and traced here on the computer. The best one takes its place, the first that holds together in one piece, and undo takes it back. *Use This One* under another picture of the slideshow puts that one in.
4. **Keep it as a template.** *Save as template* in the sheet, or *My Templates…*, keeps the design with its mark. The template then asks for the *Name*, in the window, on the phone and in the chat: *Nimm die Vorlage Familienschild mit dem Namen Muster*.

What lies outside the frame stays exactly as it was, so that rings, bars, holes and sizes are the same for each name. An opening that the name hangs in, such as the lower half of a ring, belongs to its room as a whole, so that longer and taller names fit. Drawing takes a few minutes and pictures of your plan; the same name again costs nothing.

**Read the name before you cut.** A picture model can misspell. The chat reminds you, and says so when the design would fall into several pieces because a letter or a dot has no hold.

## Many names in a design

A dozen cake toppers, baubles or signs that differ in their names come from one design and a list.

1. **Give the list.** Mark the name once, as above, and choose *Names from a List…* in the context menu of the design, or below the fields of a template in *My Templates…*. Type one name per line, or paste a table or load a CSV with a column *Quantity*. `Anna x3`, `3x Anna` and `Anna, 3` are three of Anna, also with several names in one line, such as `Anna, 2, Ben, 3`. In a table with a heading, the name of a cell stays whole, such as *Sommer, Anna*. A list makes at most 500 pieces, and the sheet says where it cut the number of each. Where the design has texts with `{Date}` or the like, further columns fill them.
2. **See what it takes.** The sheet says how many names are new, how many pictures of your plan they take, or what they cost with a key of your own, and about how long. A name that comes twice is drawn once. A name that you had drawn into this design before costs nothing.
3. **Draw them with one click.** One name after the other is drawn in the background, about a minute each, while you work on. The sheet and the chat show how far they are. A name that fails doesn't stop the others. Where the limit of your plan is reached, you stop the list or close Promptline, what is drawn stays, and one click draws the rest later.
4. **Read them.** Each name stands in letters above the design that has it, large on a click. Take another draft, have a name drawn again, or leave it out. What you left out stays out while you work on this list; another list starts with all of its names. A name with a part that nothing holds has a mark. Promptline doesn't check the spelling for you: the text recognition on the computer reads such letterings too badly to be a help.
5. **Lay them out.** *Lay on Plates* makes a piece of each name, as often as the list says, and nests them on as many plates as they need, in one step that undo takes back, and the chat names those that you left out. Each piece is one path, named after its name. *Lay Out a List on Plates…* takes the same list to the files for each plate, the time and the price.

In the chat, *Mach das für diese Namen: Anna, Ben, Clara* or *Nimm die Vorlage Kuchenstecker für die Namen …* starts the list at once, up to ten names; for more, or where the message doesn't say that they are names, the agent reads the message first. The agents use `draw_names`, `review_names` and `lay_out_names`.

A list takes a design with one marked name. Where a design has two, such as those of a couple, mark both in one frame as one name, such as *Anna & Ben*.

## Read its text

*Recognize Text* in the context menu, or `read_text` in the chat, reads the text of a photo of a sign, a scanned label or a sketch with words, in German and English, line by line with how sure it is. It takes a few seconds.

The menu writes each line that it is sure of as a text in its place, right above the picture, its letters as large as fill the line, so that a sign can be engraved again in clean letters. The picture stays to check them against. *Read the text* in the chat only shows the words.

## Depth maps and layers

- **Depth map.** *Make Depth Map* makes a picture in grey of how near each point is, near white and far black, for relief engraving, where the laser burns the far parts deepest. It lies right above the picture, which stays but is no longer engraved. Where the result isn't good enough, *Remake with Picture Model* has the picture model of the chat draw it instead, for the price that its button shows where your own key pays, and *Remake on This Computer* goes back.
- **Layered picture.** *Layered Picture…* makes a picture into 2 to 6 sheets of plywood to cut and stack, by even steps of brightness or by its own tones. The lowest is a full plate, each higher one has more of the dark cut away, and all share one frame with the number of the sheet engraved in a corner, which the next one covers; the top one has none. The sheet shows them stacked, in the colours of the material, before it makes them.

## Raster engraving

*Engraving* in the inspector of a picture says how the laser burns it; the chat does it with `engrave_picture`.

| Method | What it is good for |
| --- | --- |
| *Original*, *Grey* | the power of the laser follows the grey |
| *Floyd–Steinberg* | photos: dots spread finely |
| *Atkinson* | drawings and bright pictures: dots with more contrast |
| *Jarvis*, *Stucki* | calm, even greys |
| *Ordered* | a regular pattern, like a newspaper print |
| *Halftone* | round dots on a slanted screen that grow with the dark, 0.6 mm apart unless set |
| *Threshold* | black and white alone |

- **The lines per mm** are those of the machine of the artboard, else 10, unless you set others. xTool Studio takes the dots one to one. A picture that you make larger or smaller is engraved again the same way at its new size, as part of the same step, so that its dots never grow or shrink with it.
- **Adjustments.** Brightness, contrast, gamma and sharpen have a slider each, which shows the picture live and makes one step when you let it go. They stay on the picture, which keeps itself as it came, so you can change them again at any time. *Optimise for Engraving* sets what suits most photos, *Auto Levels* stretches the greys, and *Invert* swaps light and dark, as for slate.
- **What is clear stays clear.** The laser never burns the clear background of a cut-out, whatever the adjustments, also inverted. To burn the ground around a motif, give it a picture whose background is white.
- **Compare.** *Compare…* shows the picture in each method side by side, in the colours of the material, whole, at its actual size, or zoomed until the dots show; a drag, or the arrows, look at another part. A click on one takes it, with the adjustments. A large picture is compared on its middle. In the chat, `compare_engraving` shows them and leaves the choice to you.

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/compare.dark.png">
    <img src="images/screenshots/compare.png" alt="One photo of mountains engraved on birch in eight raster methods side by side, from grey to halftone." width="828">
  </picture>

## Sharp for its size

A picture with fewer pixels than its size needs is engraved or printed blurred. Under 80 % of the lines per mm of its engraving, 254 dpi on the X1, or of 300 dpi for a print of the O1, the inspector and the check say that it is coarse.

*Bring to 500 PPI* makes it sharp here on the computer with Real-ESRGAN, and keeps it so when its size changes. Where the model can't download, a plain enlargement takes its place, which makes up no detail, and the bar says so. The size in mm stays, and an engraved picture is engraved again.

A picture that the picture model made keeps 500 pixels per inch by itself, so that the same settings engrave the same at every size. The picture as it came stays in the project, and Promptline makes each size from it anew, never from an enlargement before. [Decision 0473](decisions/0473-generated-pictures-keep-500-ppi-made-again-from-the-picture-as-it-came.md) says why.

## Pictures from a prompt

Ask the chat for a picture, such as *a fox in the style of a woodcut*, and the picture model makes it in the background, in a minute or two, while the chat goes on. The button under the field of the chat says how pictures come, and opens who makes them:

| Choice | What it needs | Cost |
| --- | --- | --- |
| ChatGPT through Codex | the plan of ChatGPT that Codex is signed in with | nothing beyond the plan |
| OpenAI API | a key of your own | shown once a job is done |
| Nano Banana 3 or Nano Banana Pro of Google | a key of your own from [Google AI Studio](https://aistudio.google.com/apikey) | about $0.034 or $0.134 a picture |
| Nano Banana 3, Nano Banana Pro or GPT Image 2.6 through [OpenRouter](https://openrouter.ai) | a sign-in with a click, and its credit | as the list says |
| No pictures | nothing | none |

Claude has no picture model of its own, so a chat with Claude uses these too.

### Keys and sign-in

- **A key** goes into the settings under *Pictures*, where *Get a key* opens the page of the provider that makes one. Promptline asks the provider once whether it takes the key, by a request that costs nothing, and saves no key that it refuses.
- **OpenRouter** takes a sign-in in place of a key. *Sign in with OpenRouter* opens its page in your browser; once you allow it there, Promptline gets a key of its own, named *Promptline* among the keys of your account. The settings then show the credit that is left, and *Add credit* opens the page where you buy more. *Remove* takes the key out of Promptline; at OpenRouter it stays until you delete it there.
- **Where keys are kept.** In the keychain of your system: the Keychain on macOS, DPAPI on Windows, the secret service on Linux. Without a keychain, the settings keep no key. [Security design](security.md#services-and-sign-ins) says more.

### What pictures cost

Pictures of a key of your own cost your own money, in US dollars as the providers charge.

- The list names the price of a picture where the provider gives one, the row of a job what it will cost, and the chat, once it is done, what it cost and what this month cost so far.
- The inspector names what each picture cost, with its prompt.
- *Budget of pictures a month* in the settings stops a new job once the month has cost as much.

The prices are those of the pages of the providers on 20 December 2026; a provider may charge otherwise later. [Decision 0659](decisions/0659-pictures-of-a-key-show-what-they-cost-and-a-budget-limits-them.md) says how Promptline reckons them.

### Choose one of the drafts

- **Drafts side by side.** Ask for up to four. Each shows as it comes, so you see the first after the time of one picture. *Cancel* in the row of the job stops the rest; those that came stay.
- **Your choice.** Go through them with the arrows, and take one with *Use This One*. The agent goes on with it: it places it, engraves it or traces it as planned. It never chooses by itself unless you tell it to, such as *take the second one*.
- **The others.** They fold away, and *Show All* brings them back. *Place on the Canvas*, *Keep in the Chat* and *Download* are there for a picture alone.
- **For a part.** Ask for a texture of one part, such as the side of a plane: Promptline shows the picture model that part, and lays the new picture exactly over it, cut to its outline.

### Style, format and background

- **Styles for the laser.** *Style* behind the button under the chat offers line drawing, woodcut, stipple, high-contrast grey, relief and photo for engraving. Each tells the picture model what your material and your laser module need.
- **One style for the project.** The first picture that you choose becomes the style of the project, so that all sides of a box look alike. Turn it off or remove it behind the button under the chat, or take another with *As style of the project*.
- **The format.** Landscape, portrait or square, by the place that the picture is for.
- ***Without background*** asks for the motif alone on a clear background, for stickers and engravings.

### Change one spot

*Change only this* under a picture shows it large: mark the spot with the brush or the lasso, and say what changes there. Only that spot is made anew; the rest stays as it was, pixel for pixel. The phone has it too, marked with a finger. [Decision 0457](decisions/0457-drafts-come-side-by-side-one-spot-changes-alone-and-a-project-keeps-one-style.md) says how.

### Motifs of others

A character of a film, a logo or a brand is your decision: what is fine for private use, you know. The agent says so once and then makes the motif as asked.

The picture model may still refuse it by its own rules, which Promptline can't switch off and the agent doesn't try to get past. The chat then says so and names what works without it: a picture of the motif that you send, which *Vectorize for the Laser* traces into lines.

## All the way round a cup

A picture for a cup, a glass or a tumbler has no left and no right edge: its ends meet on the back, and nobody should see where. *Picture Round a Cup…* in the **+** menu, *Round a cup…* behind the button under the chat and *Picture All Round…* in the inspector of a cup open a sheet for it. In the chat, ask for *a picture all round the glass, a quiet lake at dusk*.

- **Your cup.** Type how wide it is, or how far a tape goes round it, and how high the print is. *Narrower at one end* takes the diameter at the bottom as well, and *Keep the handle free* the width that stays empty there. The sheet works out the shape of the picture from these.
- **A new picture.** Say what it shows. The picture model paints a stretch of a panorama whose quiet parts lie at its ends. *Flowing, no hard edge* lets the print end at the top and at the bottom in the shapes of the picture, on the bare cup.
- **One of your own.** Choose *One of mine* and a file, or select a picture on the canvas first: only its ends are joined.
- **How the ends join.** First Promptline tries it here on your computer, in a few seconds and for nothing: it lays the ends over each other where they are most alike, cuts along the line where they differ least and evens out what is left. Where that would take too much of the picture, or the join could still be seen, the picture model paints what lies between the ends, with both of them in view. *Joins the ends* leaves it to one of the two.
- **An honest answer.** Promptline measures the join against every other place of the same picture, by its colours and by its lines, and says whether somebody who looks for it still sees it. *Try Again* makes another one.
- **See it first.** The cup turns under the pointer and with the arrow keys, with *Show the Join* in front, and below it lies the picture twice side by side.
- **Onto the artboard.** *Put on the Artboard* lays the artboard round the cup and the picture round it, exactly as wide as the cup is round and below everything else, so that names and motifs lie on it. The next one takes its place. What later makes its pixels anew, such as 500 PPI, the dots of an engraving or the white under a print, works round and round as well, so that the ends stay joined. Where you change the size of the picture or of the cup, the check says by how many mm the ends miss each other.

With a handle, the ends lie on both sides of it and never meet; the motif lies across from it. Where the print is more than twice as high as the cup is round, as on a pen, the way is too short for the picture model to paint between the ends, so they are joined here alone.

[Decision 0800](decisions/0800-a-picture-round-a-cup-is-joined-here-first-and-measured.md) says why it works so. [Round a cup](xtool-devices.md#round-a-cup) says how the O1 and the X1 take it.

## Where the pictures are kept

A picture on the canvas is part of the project file, with its prompt, its provider and its model where it was generated. What the chat makes, such as new pictures, guides and exports, stays in the data of the app, in `chat-files` beside the settings, so that a chat opened again after a restart still has them. The project keeps small previews of the new pictures.

*Pictures and PDFs* beside the search of the chat shows everything that the chat made in one sheet, the newest first, to look at, to download or to draw on.
