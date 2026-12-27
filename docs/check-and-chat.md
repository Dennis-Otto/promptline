---
description: "How Promptline checks a design before it goes to xTool Studio: findings with their places across all layers, what a template brought, findings left as they are, areas kept free, and how the chat checks the agent's work, waits for it, answers a click fast, says what each task cost and goes on when a limit of the plan stops the agent."
---

# The check and the chat

Promptline checks the design for your machine as you draw, and the chat works with what it finds.

- **The check:** [what it finds, and where](#findings-with-their-places), [leaving a finding as it is](#leaving-a-finding-as-it-is), [keeping an area free](#areas-kept-free)
- **The chat:** [looking things up on the web](#research-on-the-web), [mirrored for an engraving from behind](#mirrored-for-an-engraving-from-behind), [drafts to choose from](#drafts-to-choose-from), [an agent that says nothing](#a-turn-that-hangs)
- **Your plan:** [what a task costs](#what-a-task-costs), [what happens at a limit](#when-a-limit-stops-the-agent)

## Findings with their places

A click on the shield in the status bar lists what the check found, and a click on a finding shows its place with a red ring:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/check.dark.png">
  <img src="images/screenshots/check.png" alt="Four findings of the check in a gearbox, the first chosen: a red ring where two wheels lie 0.4 mm apart, and the answer of the chat." width="1280">
</picture>

The check looks at the parts of all layers at once. A part is a group, or an object of no group. It finds:

- **Parts larger than the machine:** a part to cut that the working area doesn't take, whichever way it lies, such as a sign of 900 mm for the 615 mm of the X1. This is an error, and [the part splits into pieces that join](xtool-devices.md#a-part-larger-than-the-machine). What lies on it, such as its holes and its engraving, is no finding of its own.
- **Outlines left open:** a path to cut that doesn't come back to where it began, so that what it goes round stays in the sheet. An outline that ends within 0.05 mm of its start counts as closed, and so do the single lines of one path that meet end to end all round, as a DXF often has them. A straight slit in a part is meant so.
- **What is worked twice:** objects of the same shape in the same place that the machine cuts or scores twice, or that one layer engraves or prints twice; lines that two objects share; and an outline that one path holds twice, as drawing programs export it. The same engraving on another layer is a second pass and no finding.
- **Outlines that cross:** two parts to cut, or the outlines of one object, such as the letters of a script that run into each other: the parts come out in pieces. *Join* in the inspector makes one piece of the letters of a text.
- **Parts on each other:** parts whose outlines cross, of whatever layers, and a group that lies wholly on another group, as a plate laid on a plate. A hole or an engraving of no group inside a part belongs to the part and is no finding.
- **Parts too close:** two parts to cut, on any layers that cut, nearer than the least gap of 1 mm, unless one lies in the other. They would burn into each other or break apart between them.
- **Parts on an area kept free:** anything made that lies on an [area kept free](#areas-kept-free), inside it, around it, or nearer to it than the gap. This is an error.
- **Parts off the material:** with a photo of the bed under the drawing, anything that reaches beyond the material that the camera found, and a part to cut that lies over a hole or a burn in it, as in a sheet that parts were cut from before. What the drawing itself engraved or printed there before the photo is no hole. Acrylic and glass may be clear, so that no camera sees the sheet: a part of such a material that lies wholly beside what the photo found is no finding, nor is a print without a margin that covers a whole piece and at most 5 mm more. A zone that you or the agent set by hand says where the material lies, and the check goes by it.
- **Vinyl under a laser:** a layer cut in vinyl (*Vinyl…*, `make_vinyl`) or in heat transfer vinyl on a plate that the X1 cuts, also after the O1 printed it. Vinyl is PVC, which gives off chlorine under a laser. This is an error.
- **Off the printable area of a blank:** in a drawing for [one of your blanks](editor.md#your-blanks), what reaches beyond where it takes print, such as onto the rim of a glass or beside a round slate.
- **A material that is none for a laser:** the material of the drawing, by its name, where the X1 works on it: PVC and vinyl, ABS, PTFE, polycarbonate, and glass or carbon fibre in resin, under these names and their most common brands. They give off toxic gas, eat the machine or catch fire. This is an error. A name that only may be one of them, such as artificial leather, is no finding: look at its data sheet.
- **Webs too thin:** a web of material between two cuts of a part narrower than holds, as between a hole and the edge of the part, or between two holes. The least web is 80 % of the thickness of the material, at least 1.5 mm, and the kerf of the layer besides: 2.55 mm for 3 mm plywood with its kerf of 0.15 mm. The thickness is that of the part, where it has [one of its own](3d.md#parts-of-several-thicknesses), else that of the 3D assembly, else that of the material of the drawing, else 3 mm. Its place is the middle of the narrowest spot. A living hinge, a puzzle, vinyl to weed and a kiss cut are left out, being thin by design, as is a web narrower than the kerf, which the check names as too fine.
- **Parts of another thickness with the same values:** a part of [a thickness of its own](3d.md#parts-of-several-thicknesses) that the laser cuts by the same power and speed as parts of another thickness, on one layer or on two with the same values, as a material gives them to every layer. 5 mm doesn't come apart by the values for 3 mm. On a layer with values of its own, the part is no finding.
- **What the laser makes otherwise than the canvas shows it:** a line to engrave drawn 1 mm wide or wider, which it engraves as thin as its beam, until *Outline stroke* turns the line into an area; a white or light area to engrave, such as the white background of an SVG, which burns like any dark one, as the laser goes by the layer and not by the colour; and a picture on a layer that cuts or scores, of which no machine makes anything.
- **Marks over a cut:** a text or a small closed shape that the laser burns mostly onto one part, and that reaches over the part's edge, into a slot of a finger joint or over a hole, by more than 0.3 mm, so that the cut takes a piece of it away. Its place is where it reaches furthest over the cut. What crosses a cut on purpose is left out: a pattern of many shapes or of six or more alike, an area that runs over the edge across most of its own width, as a bleed does, a picture, anything printed, a mark that lies across several parts, an ornament round a hole, a mark in a group with its cut, and marks to build by, such as glue lines.
- **Parts that fall through the bed:** a part to cut that is smaller than a cell of the honeycomb every way, or than the space between two slats, falls below the bed or stands up in it, where the head runs into it. How wide a cell is, only you know: measure it with a ruler and enter it as *Cell of the bed* under *Laser* in the settings. Until then, the check doesn't look for small parts, as a text to cut has many. What falls out of a hole is waste and doesn't count, nor does a strip that lies across the walls, nor a part with tabs.
- **Pins that don't fit their holes:** once the parts are placed in 3D (`place_parts`), a hole whose part through it, such as an axle or a pin, doesn't fit it. Its place is the middle of the hole on its plate, with the hole and the part through it.
  - **Too tight:** the part through the hole, or the board in a slot open at an edge, is larger than it and reaches more than 0.2 mm into the material around it, so it doesn't go in or splits the part. Where the outlines of a box or a kit make up for their kerf, a press fit overlaps by as much in the drawing, which counts as a fit.
  - **Too loose:** the part through it fills less than 85 % of the hole, such as a square axle in a round hole, so it turns loose or doesn't grip. A slot, in which a part slides by design, is never loose along its length, and neither is a hole that turns on its pin by a hinge of the assembly, such as the knuckles of a lid or the discs of a lock.
  - **Slots wider than the board:** a slot is more than 0.5 mm wider than the board that stands in it, as in a kit drawn for plywood of 4 mm and cut of one of 3 mm, or a gap in an edge is that much wider than the finger in it, so the joint wobbles.
- **Marks that the assembled piece hides or shows the wrong way:** once two parts or more are placed in 3D, Promptline looks at each engraving, score and picture on its own model of the piece, without SolidCraft. Its place is the middle of the mark, with the mark, its part and, where one covers it, the other part.
  - **Covered:** another part lies on the mark or close in front of it and covers 8 % of it or more, such as a steering wheel over a name or a wall over a motif. The finding says how much and which part.
  - **Facing into the piece:** the mark lies on the side of a part that faces into the piece, while its other side shows, so that the part is likely turned over. A plate whose name says inside, such as "Lid inside", faces in by design, and so does the back of a part that another plate holds.
  - **Upside down or on its side:** a text or a picture on a wall that doesn't stand upright, with how far to turn it.
  - **Read from a hidden side:** a text on a lying face, such as a floor or a seat, that reads from a side that the parts around it hide, while another side shows it better.
  - **Across the others:** a text on a lying face that reads across the texts of most other lying faces, such as one read from the side among texts read from the back.

  Marks to build by are left out, by their name or that of their layer, such as glue, assembly or part numbers and the letter that `label_parts` scores on each part where the assembled piece hides it, and so are an outline that the part lying on it covers, a pattern over a whole face, a mark in a hole of its part, the digits round a dial, slanting texts, and the marks of Promptline's own hinges, latches and locks. The agent hears of these marks in the answers of `place_parts`, `assemble_parts` and `offer_3d_view` and after its turn, and lets one stand that is meant so.

  Where a part is placed anew the other way round, such as an axle turned to meet its frame, the texts and pictures that lie on it turn with it and then read from behind. The answers of `place_parts` and `assemble_parts` name them at once, so that the agent turns them back. The check doesn't: a loading bed reads from the tail and a bonnet from the front, so which side is right only you know.

Every finding has its places: the ids of the objects and the point in mm where they meet. Choosing a finding in the list of the check selects its objects and zooms to its place, with a red ring around it; the next click on the same finding goes on to its next place, and the list stays open, so that the user can step through them. A finding of a layer, such as a hidden layer, opens the layers instead.

Each finding says what is wrong and what to do about it. Where that takes no eye for the design, a button beside it does it, as one step that undo takes back:

- **Remove Doubles** keeps one of the objects that lie on each other, the lowest that isn't locked, and takes the second outline of a path away.
- **Close Outline** joins single lines that meet end to end all round into one path, and closes an outline whose gap is at most 0.5 mm. An outline with a wider gap stays as it is, as Promptline can't know what belongs there.
- **Split into Pieces** cuts a part that is larger than the machine into [pieces that join](xtool-devices.md#a-part-larger-than-the-machine), as few as fit. *Other Seams…* in the note that follows takes it back and opens the sheet, where you move the seams and choose the joint.
- **Bring Slots to 3 mm** changes every slot of the assembled parts that is as wide as those of the finding to the board that stands in them, and every tab as long as the slots were wide to its thickness, where a slot is too wide or too narrow. Each slot keeps its middle, and nothing else moves. A box with finger joints and a hinge, a latch or a lock draw theirs from their numbers, so change their thickness instead.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/slots.dark.png">
  <img src="images/screenshots/slots.png" alt="A crate whose slots are too wide for its boards of 3 mm: the check says by how much, with the button Bring Slots to 3 mm." width="1280">
</picture>

- **Hold with Tabs** gives each part that would fall through the bed two tabs of 1 mm, across from each other, which keep it in the sheet until you break it out. The inspector changes how many and how wide. The letters of a text and a path with a large part beside its small ones stay as they are, as tabs are of the whole object.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/small-parts.dark.png">
  <img src="images/screenshots/small-parts.png" alt="A plate and tokens to cut: the check names the two small ones that fall through the cells of the bed of 8 mm, with the button Hold with Tabs." width="1280">
</picture>

## What a template brought

A file or a template that the user puts in, an SVG, a DXF or a project of xTool Studio, may already have parts close together or on each other on purpose, such as the teeth of two gears that mesh. Each finding that such a file brought, at the moment it came in, is marked **In the template** in the list and stays there. Shapes that come in on a layer that scores or has no process yet, count as cut for this as well, so that the mark is there where the user has the layer cut later. The check that follows a turn of the agent never gives such a finding to the agent, so that the agent doesn't change geometry that is meant so.

## Leaving a finding as it is

The tick beside a finding, **Leave as it is**, lets it stand: the list no longer shows it, and a line under the list counts the findings left so, with **Show again** to bring them all back. Each is one step of the history, which undo takes back. The document keeps the keys of the findings left so, at most 5000, and a finding comes back only where it changes: a finding of the same kind between the same parts keeps its key while the parts move.

It keeps their places as well, each with its kind: a finding of the same kind found again within 2 mm of a place left so stands too, though its parts are new. So a part that the agent or a tool draws anew where it was, such as the cut lines around a print drawn again, doesn't bring its finding back; moved farther, it does. **Show again** takes the places away with the keys.

The agent does the same with `acknowledge_findings`, with the keys that `check_document` and the automatic check name, or with a kind and the objects it concerns, by their places too; with `restore`, it shows them again, with their places. `check_document` lists the findings left so with `accepted`.

## Areas kept free

An area kept free is a helper that the laser never runs: a rectangle, an ellipse, a path or a picture, with **Keep area free** in the row of the helpers of the inspector, or the tool `reserve_area`, given objects or a rectangle in mm. The canvas fills it in light purple. On any layer, shown or hidden:

- the check finds every part that lies on it, inside it, around it, or nearer to it than the gap;
- the nesting lays no part there;
- the export, the lengths of the cuts and a job leave it out, as they do with any helper.

The place it covers is the inside of its closed outlines on the artboard, the frame of a picture, or the line of an open path. Turning the helper off ends the area as well. A clamp that holds the material, a screw, or a place for another part later are what it is made for.

The clamps, weights and magnets that a photo of the X1's bed finds come as areas in one click: **Keep holders free** in the sheet of the X1 or in the menu of a right click on the canvas, or `reserve_area` with `holders`, makes one area for each holder that none covers yet, a rectangle turned with it and 2 mm larger, named *Holder* and its number. One step, which undo takes back ([xTool devices](xtool-devices.md#x1)). A holder that an area covers, one of yours too, never gets a second one, and *Open in xTool Studio* from the chat waits only for holders that a part of the job lies on or comes too near to, not for a clamp at the other end of the bed.

## The check after a turn of the agent

After a turn that changed the drawing, Promptline checks it and gives the agent, once, the findings that the turn made, each place with its objects, its point in mm and its key, at most eight places of a kind and the count of the rest. It never sends a finding that was there before the turn, one that a template brought, one that is left as it is, or one that it sent already. The message asks the agent to fix a slip and look at its place with `render_preview` and a region around it, and to leave what is meant so with `acknowledge_findings` and one sentence, without changing anything else. The settings turn this check off.

## Pictures to check with

`render_preview` draws what the agent needs to judge a place, small unless asked, at most 768 pixels on the longer side:

- **Where:** the artboard, some objects or groups alone (`ids`), only their box (`zoom`), or a region in mm (`region`), up to 1600 pixels and 2540 dpi, so that a gap of 1 mm shows as a gap.
- **How:** as the window draws it, as outlines in the colour of their process without fills (`outline`), so that the openings of letters show as the laser follows them, over the photo of the bed (`material`), or as it looks burnt into its material (`as-lasered`).

## Dictate a message

Say what you want instead of typing it. The microphone beside **Send**, *Dictate a Message* in the menu or **Ctrl+Shift+D** (**⇧⌘D** on macOS) starts it, and the field shows how loud you are and for how long you have spoken.

- **Done:** a click on the microphone or **Enter**. The text goes where the cursor is in the message, and waits there: read it, correct it, and send it yourself. **Ctrl+Z** takes it back.
- **Thrown away:** **Escape** or the cross.
- **Long is fine.** Promptline writes while you speak, in parts that it cuts in your pauses. After ten minutes it ends by itself.
- **The words of the trade** come out as they are written, such as *acrylic*, *kerf* or *xTool Studio*, and so do the names that stand in your drawing. A size comes in digits, such as *3 mm*.
- **The language** is that of the window, German or English. Where you clearly speak another, it is written in that one.

**Nothing you say leaves your computer.** [Whisper](https://github.com/openai/whisper), the free speech recognition of OpenAI, runs in Promptline itself, and the recording is never kept. Promptline asks before it downloads it, once, and takes the one that your computer runs well:

| Your computer | Model | Download | A sentence takes |
| --- | --- | ---: | --- |
| A graphics card that calculates in 16 bits, as most of the last years do | Whisper large v3 turbo | 565 MB | a second or two |
| Any other | Whisper small | 250 MB | ten seconds or more, a minute of speech about as long again |

The smaller one makes a mistake now and then, such as the German *Leser* for *Laser*. The agent mostly understands what you meant.

On the phone, the microphone of its own keyboard does the same ([Promptline on your phone](phone.md#write-to-the-agent)).

## Research on the web

Send a link, or ask the chat to look something up: *How large is the hole of a nest box for blue tits?*, *What does a Raspberry Pi 5 measure, and where are its holes?*, *Look at this page and build me the box.* It searches the web, reads what it finds, and names the page that it took something from.

- **Links in your message** are loaded before the agent starts. It then opens what the page shows and leads to: pictures, drawings as SVG, PDFs and models of 3D come into the chat as files, which it places, traces or takes apart as if you had sent them.
- **Pages that a browser draws,** such as many shops, are opened in a window that never shows. The agent can look at such a page too, to take a product on it as a model.
- **By itself** it looks something up where a fact decides the design and it isn't sure of it, such as the measures of a device. It doesn't search for what you or the drawing say.
- **What it does shows in the chat,** as *Searching the web: …* and *Reading nabu.de*.
- **The pages that it names are links.** The site follows words that say something else, such as *a study (nabu.de)*. A click shows the whole address and asks before your browser opens it. An address of a device in your home network, or one without *https*, stays text.
- **Off.** *Assistant uses the web* in the settings, under *Chat*, keeps the chat off it. Links that you write are still loaded.

The search is that of Claude Code or Codex, on your own plan, without a key. Promptline reads the pages itself, in a session without your sign-ins, so a page behind one stays closed. It opens only addresses from your messages, from a search and from pages that it read, and never one of your home network, where the X1, the C1 and the O1 are ([decision 0713](decisions/0713-the-chat-searches-by-its-agent-and-promptline-reads-the-pages.md)).

## Mirrored, for an engraving from behind

What you engrave on the back of clear acrylic or glass is read through the sheet, so it has to be mirrored on the plate.

- **Say it.** *Mirror it*, *I need it mirrored* or *spiegeln* runs at once on your computer, without the agent and its quota. What you selected turns over side to side about its common middle, or a single object or group that you name. With nothing selected, all that shows on the plate does. It is one step, and **Undo** takes it back.
- **What stays.** Locked objects and layers, alignment marks, the area of a clamp and an outline traced on a photo lie where something real lies, so they stay, and the answer says how many. A print on the back of acrylic and vinyl to iron on go to the machine mirrored already, so those the agent answers.
- **Or click it.** Where the material of the drawing may be clear and a text is engraved the right way round, *Mirror (engraved from behind)* stands first among the buttons over the field of the chat. Nothing is mirrored by itself, and the check says nothing about it: most engravings on acrylic are made from the front.

## Drafts to choose from

Ask for drafts, such as *show me three*, and the agent lays two or three side by side: one on the artboard, the others beside it. A click on *Take Variant B* keeps that one and takes the others away, as one step that undo takes back. Or say it in the chat: *take B*.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/variants.dark.png">
  <img src="images/screenshots/variants.png" alt="Three drafts of a sign for a reading room side by side in birch, a plate, an arch with laurel and a round one, each with its button." width="1094">
</picture>

## The steps of an answer

While the agent works, the chat shows each step as it comes. Once the answer is there, four steps or more in a row that went well fold behind one row, such as **28 steps**, so that your question, the pictures and the answer stay in sight. A click on the row, or Enter on it, shows them again. A step that failed stays in sight, and so does everything that the agent wrote or made. The search of the chat finds the steps too, and opens the row that it finds one in.

## A turn that hangs

Where the agent says nothing for 60 seconds, other than while a tool of Promptline runs, such as a nesting, the chat shows **No answer for 60 s**, counting on, with **Try again** and **Stop**. Try again ends the process and sends the message again; where the agent had already changed the drawing, it asks the agent to read the drawing again and go on with what is left, without doing again what is done. Stop ends the turn as the stop button does. While Claude Code writes the call of a tool, such as a whole drawing in one step, it says nothing until all of it is written: there the chat waits 5 minutes before it asks.

## A click answered fast

The buttons under an answer of the agent, such as *Open it in xTool Studio*, send what they say. A click on one that only goes on with what is there, as the rule of [the model Automatic](mcp.md#the-model-automatic) says, goes to the fastest model, Haiku, from any model that the list under the chat chose, and with Codex at the low effort. With the default of Claude Code it stays, as switching from it would start Claude Code anew, which takes longer than Haiku saves. A button that starts something new, such as *Make a new version*, goes as the chat chose.

## What a task costs

Under the last answer of each task, a quiet line says what it cost, such as *3 min 12 s · 1.2M tokens, 98 % from the cache · 4 % of the 5-hour limit · 1 % of the weekly limit*:

- **How long it took,** from your message to the end of the last turn of the agent, the check after it and what you wrote meanwhile included, as Promptline measures it.
- **Its tokens:** all that went in and came out, and the share that the agent read from its cache, which costs a plan far less.
- **How much of the limits of your plan it used,** in points of the 5-hour and of the weekly limit, from what the agent told before the task and after it. Where a gauge shows whole points only, as that of Codex does, a task that moved it less than a point says *< 1 %*. Where the agent told no such limits, as Claude Code with a key of the API, the line says the estimate of Claude Code in dollars instead.

Under the button below the field, a line shows what is left of the 5-hour and the weekly limit of the agent that you chose, and when each starts anew: *5 h: 76 % left until 15:43 · Week: 75 % left until 25/12*. It turns orange once less than a tenth of one is left, and shows the whole of a window once its time came. Its hint says when the agent told it.

- **Codex** writes the tokens of its thread and the limits that the server of ChatGPT told after each answer into the file of each of its sessions, `sessions/YYYY/MM/DD/rollout-…-<thread>.jsonl` in its home (`CODEX_HOME`, else `~/.codex`). Promptline reads the end of the newest of these files as the chat opens and before each task, and the file of the thread after each run; the tokens of a run are those of the thread after it less those before it.
- **Claude Code** answers the request `get_usage` of its protocol with the limits of your plan, with a decimal, and the result of each turn with its tokens and the estimate in dollars of the session so far. Promptline asks before the message and after the result, and waits at most three seconds for the answer after it. As the limits of Claude Code come only from Claude Code, the line under the field shows what it told last, which Promptline keeps in `agent-limits.json` in its data for the next start.

A task of which the agent told nothing, as one whose agent didn't start, gets no such line. The limits are those of your account: what your other chats with the same agent used meanwhile, in a terminal or on another device, counts for the task as well. The line under the answer stays in the chat of the project, and the phone shows it too ([Promptline on the phone](phone.md)).

### A long chat

Each step of an agent, such as a round of tool calls, reads the whole conversation again, from its cache, so a message costs more the longer the chat is. Once a chat has grown to 200,000 tokens, the agent sums it up by itself, which takes about a minute and which the chat says while it goes on. It keeps what you agreed on, reads the drawing anew, and goes on in the same chat; what you see of the chat stays as it is. Before, the agents did so only near a million tokens, and in a long evening one click on *Open in xTool Studio* read almost five million. For Claude Code, `CLAUDE_CODE_AUTO_COMPACT_WINDOW` in your environment takes another number. For another project, a new chat costs least.

## When a limit stops the agent

A long task can run into the 5-hour or the weekly limit of your plan. Promptline sees it coming, keeps what is done, and goes on where the agent stopped.

- **Before it stops.** Once less than a tenth of the 5-hour or the weekly limit of the agent is left, a quiet note in the chat says so, such as *Only 6 % of the 5-hour limit of Claude Code is left, until 15:43*, once for each window until it starts anew. The agent gets a note too: to keep a checkpoint, named *before limit*, and to note with the tool `note_progress` what of the task is done and what is still left, again after each part. The chat shows that note as *Still to do*, with what is done under it. Claude Code reads it at its next step, where the limit runs short while it works; Codex tells its limits only after its turn, so it reads the note with the next message.
- **When it stops.** Promptline knows the limit by what the agent says: Claude Code by the event `rate_limit_event` that says *rejected* and by its message *You've hit your session limit* or *weekly limit*, Codex by its error *You've hit your usage limit*, with the time in *Try again in …* or *Try again at …* where it says one. A turn that the server only turned down for a moment, or that goes on with usage beyond the plan, doesn't count. Under the task, a row says that the agent stopped at a limit and when it starts anew, from the time that the agent told, else from the window that is used up, and a minute after it, so that it surely started anew. The session of the agent stays, and no *Try again* shows, as the limit would stop it again.
- **It goes on by itself.** With **Go on after a limit** on in the settings, as it is unless you turn it off, the row counts down, *It goes on by itself at 15:44 · in 1 h 12 min*, and the chat then sends *Go on with the task.* in the same session. The agent reads where it stopped: to look at the drawing as it is now, to do what is left without doing again what is done, and what it noted as still left.
- **You can cancel it.** **Don't go on by itself** ends the countdown; the row then says only when the limit starts anew. A message of your own goes on with the task as well, with the same note for the agent, and the countdown ends. The row is part of the chat of the project: once you saved it, it is there after a start of the app too, and where its time passed meanwhile, the chat waits 30 seconds more, for you to see it and to cancel it.
- **Or switch at once.** Where the other agent is set up and its limits leave it something, the row offers **Continue with Codex**, or **Continue with Claude Code**. A click chooses it for the chat and sends *Go on with the task.* With **Switch agents at a limit** on in the settings, off unless you turn it on, the other agent takes over at once, without the click.
- **What the other agent gets.** As the session of one agent can't go on with the other, the new one gets a compact handover before the message: what you wrote and the last answer to each, as when you switch agents in a chat (at most 12,000 characters, the newest kept), the steps that the stopped agent made in the drawing, what it noted as done and as still left, and the drawing in one line, how many objects on which layers, how many plates and the checkpoints kept, to look at with `get_document` first.

## Rules for the agent

The instructions of the server tell the agent what went wrong before:

- to say that a design is done only after it checked it: `check_document`, then a preview of each place with a region, and of the whole in outlines, compared with the template; not to fill the openings of letters only to look right;
- never to bring back what you took back or removed: with your next message, the agent hears in a few words what you undid, brought back or changed by hand since its last answer;
- to put parts to cut on a layer that cuts, and to hand over with `open_in_xtool` or `save_xtool_files`;
- where the user says "selber" or "you decide", to decide and say what it chose; among pictures it made, to let the user choose;
- for 2D work on material on the bed, to read the material and the photo of the bed first, and to keep clamps free with `reserve_area`;
- for the same design with other names, to make one with `personalize_picture` as a sample, then all, then to trace, size, put on a cut layer and nest them.
