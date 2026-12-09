# Long work runs beside the window, and the user watches it happen

- Status: accepted
- Date: 2026-12-09

## Context

The chat logs of Promptline and the user's own use showed the same few troubles again and again:

- **The window froze.** Nesting, the recovery copy, the price and time of a job and opening a large project all ran on the main process or in the window, so Windows said "Anwendung reagiert nicht", and switching between projects took five seconds.
- **The chat worked blind and slowly.** The model took most of the time of a turn. It made thousands of small calls, read megabytes of document to find one box, rebuilt a design by hand for each name, and couldn't name a group where a tool wanted ids.
- **The user wants to watch.** They want to see on the canvas what happens as it happens, also when the chat nests or edits, and never a frozen window instead.
- **Materials were fixed.** The user couldn't keep their own materials or the values that worked for them, so each project started from the built-in values.

These are the decisions of release 1.5 that change how Promptline works, not only what it can do.

## Options

Where long work runs:

1. On the main process, in small slices between events.
2. In worker threads, one for the jobs of a project and one for nesting, with the result handed back as one step.
3. In a process of its own, like the picture tools.

How the chat changes many things at once:

1. Many calls, each its own undo step.
2. One call that runs a list of tools, as one undo step, each change shown as it happens.

Where the user's materials live:

1. In each project.
2. In a library file beside the built-in materials, with only what the user changed, and the chosen material named in the project.

Where depth maps for relief engraving are made:

1. Only by the picture model, Claude or Codex.
2. On the computer, with a small depth model downloaded once, and by the picture model when the user isn't happy with it.

## Decision

Option 2 in each case.

### Work beside the window

- **The work thread** (`src/main/work/`) runs the jobs of a project: packing and unpacking the file, the check, the time and the price of a job, new problems. It is one worker thread, started at the first job. It falls back to running the job inline when it can't start, or after it fails three times.
- **The nest worker** (`src/main/nest-worker/`) nests in a thread of its own. Its code is bundled to one file and started with `eval`, so it runs from the app's asar archive. Without a worker it falls back to 25 ms slices on the main process.
- **Live.** About every 120 ms, nesting shows the best way so far on the canvas and the phone, with a bar above the canvas that says how far it is and offers to stop. The preview is no undo step; the result is one. Escape, the stop button, a new nesting and any edit cancel it, and then nothing moves.
- **Writing files.** The recovery copy is written to a file beside it and then renamed. A crash mid-write keeps the copy before.
- **Switching projects.** The drawing of the other project shows at once, at its saved view, before its chat. The chat is laid out a frame later.

### Nesting

- **Turning.** Nesting turns parts by the whole degree. It tries the long sides of the hull and the smallest box, refines by 1 to 3°, and tries 0 and 180° as well. Without turning it keeps 0 and 180°, for the grain.
- **Ranking.** Fewest parts left, then most placed, then the largest empty rectangle on the last plate, then the smaller box.
- **Determinism.** It tries a fixed list of orders, so the same parts always nest the same way. The time limit is only a safety.
- **What blocks.** Objects on visible layers block nesting, and so do helpers on any layer. Drafts B and C of variants don't.

### The chat

- **Many calls in one.** `run_tools` runs a list of tool calls in one round of the model. Its changes are one undo step under its label, and the window shows each as it happens, 40 ms apart. Where a call fails, the whole batch is taken back. A proxy of the history notes the batch's own steps, so the tools stay as they are and a step the user makes meanwhile is never merged or taken back. What waits for the picture model, the user or a machine, and what changes the user's library, is refused inside it.
- **Groups.** Every tool that takes objects takes groups and layers too, through `idsOf` in `refs.ts`.
- **Lean answers.** `get_document` gives a summary from 150 objects on, pages through the rest and never sends picture data. Tools that change sizes return the new box, so the agent needs no second read.
- **Checkpoints.** The agent and the user can mark a state and go back to it in one step. Checkpoints live in memory, per tab, and are lost on quit.
- **Pictures by key.** The phone and the slideshow refer to pictures by their sha256 key. The pictures themselves come from a cookie-guarded address, and a stale key is refused.
- **Sketches.** A hand sketch reaches the agent as an attachment. With the drawing behind it, the agent gets the millimetres of each pixel, and it is told to read the sketch roughly, in context, not to trace it.

### The user's materials

- **The file.** `materials.json` in the user's folder keeps only the user's own materials, the changes to the built-in ones and the hidden ones. The library is the built-in materials with these laid over them, so "Standard wiederherstellen" is trivial, and improved built-in values still reach the user where they changed nothing.
- **The project.** The project names its material with a new operation, `set-material`. A project with a material the library lacks opens with its own values.
- **Presets.** A preset sets power, speed, passes and kerf of a layer as one undo step. The dropdown of each layer offers them, and saving one is its last entry.
- **Material tests.** A test grid gives each cell a layer of its own, so its values reach xTool Studio as a profile of their own, with no new export code. A grid has at most 10 × 10 cells. The group of a test knows the material it tests and, for a kerf test, the kerf of each slot, so a click on the best cell saves its values as a preset, and a click on the slot that fits saves the kerf, to that material in the library.
- **Example photos.** They keep only a colour, a texture measure and a small thumbnail. Each photo is one more look of its material when Promptline recognises the material on the bed.

### Depth maps

- **The model.** Depth Anything V2 Small, quantized, 27 MB, under Apache-2.0. It is downloaded on first use into the user's folder, from a pinned revision, and checked against its SHA-256. It never ships with Promptline, and the bar above the canvas shows the download.
- **Where it runs.** ONNX Runtime Web, as WebAssembly in a worker of the page, on one thread. It needs no native module for each system and no change of the page's headers. The main process only downloads and checks the model and hands it to the page. A map takes 3 to 4 s on the computer this was built on.
- **The map.** It lies over the picture, at the picture's own pixel size, near white and far black, and is engraved in grey. The picture stays, set to no process, in the same undo step. A field `depth` on the picture marks a map, so it can be made again, the other way round or by the other route, in place.
- **The picture model** makes a map from the same picture through the existing picture jobs, with the same steps after it.

### The check

- **Places.** Each finding names its places in mm, each with a key of its kind and its objects. A click in the list goes to the next place and rings it on the canvas.
- **Let stand.** A finding the user or the agent lets stand is kept in the drawing, under its key, as one undo step, and neither the list nor the agent sees it again. Findings that an imported file brought are marked as the file's when it comes in, so the agent never hears of them.
- **The agent's review.** After a turn, the agent hears only places that are new, not let stand, not the file's and not told before in this chat. The check runs on the work thread for it, and for `check_document`.
- **Areas kept free.** An area kept free, such as under a clamp, is a helper with `reserved`, never lasered, that the check and the nesting treat as taken. No new kind of object was needed.

### Making things

- **Codes.** QR codes, DataMatrix, Code 128 and EAN-13 are one filled path each, whose dark modules are merged into few closed outlines, so the engraving has no seams. The path keeps the code's content in a field `code`, so a double click opens it again. Promptline encodes them itself, apart from the QR code, which the existing qrcode-generator makes.
- **Stamps.** A design becomes a rubber stamp in one step: mirrored, the field around it engraved away inside a frame, and the frame cut with a notch at the top. The window computes it with CanvasKit, like the other geometry. A rubber material is added to the library where it lacks one.
- **Inlays.** The kerf goes into the outlines themselves: the pocket shrinks by half the kerf of the base, and the insert grows by half the kerf of its own material, less the fit. The groups say so, and the kerf of their layers leaves them alone, so nothing is applied twice. The inserts go onto a new plate and nest there live. Sharp inner corners, which the beam can't cut, are rounded by half the kerf where the user wants.
- **Series of names.** `personalize_design` fills a list of names into the text of a design, a copy each, fitted to the box of the text and nested, in one step. `personalize_picture` has the picture model draw a design anew for each name, where the name is drawn into the picture.

### Photos

- **Adjustments.** Brightness, contrast, gamma and sharpness live on the picture's raster, so they can change again at any time, depth maps included. The canvas shows them live while a slider moves, and letting go makes one undo step.
- **Compare.** The raster methods, halftone among them, are computed one after another in the dither worker, and their tiles appear as each is ready. `compare_engraving` gives the agent the same previews, and the user picks.

### Fidelity

- **Even-odd fill.** It is resolved when the SVG is imported, by turning the parts at odd depth against their outline. The document needs no fill-rule field, and the exports stay nonzero.
- **Laser-quality tracing.** Pictures are traced at their own pixels, scaled up to four times. Near-circles snap to true circles.
- **Remove Background.** It works locally, as a flood fill from the colour of the border, not with a model.
- **Geometry results.** Every geometry result is made nonzero (`makeAsWinding`), so holes stay holes. Unions run as a pairwise tree, and the geometry may take 60 s.

## Consequences

- The window answers while Promptline nests, saves or checks. A project switch takes milliseconds.
- There are two more threads to keep working in the installed app. Both fall back to the main process, so a broken worker makes Promptline slow, not broken.
- The work thread runs its jobs one after the other, so a long check waits for a save. Nesting has its own thread for that reason.
- Any edit cancels running nesting. The user can't keep working while it runs, but can always see it and stop it.
- Checkpoints aren't saved in the file.
- A depth map needs the internet once, for the model, and about 600 MB of memory in the page while it runs. The model's revision and hash are pinned, so a new model needs a release.
- `add_test_grid` became `make_material_test`, and `add_qr_code` became `add_code`: an agent that knew the old names finds the new ones in the list of tools.
- The engraved numbers of inlays, the rubber values of stamps and the starting ranges of material tests haven't been tried on a laser yet.
- The user's materials stay on their computer. A project carries the values of its material but not the library itself.
