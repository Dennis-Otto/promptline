---
description: "How fast Promptline is with a large project: the benchmark of projects of sizes S to XL, what each operation costs, where the time goes, the fixes ranked by what they gain, pictures outside the document, the 3D view and SolidCraft, and the guard that keeps it fast."
---

# Performance with large projects

Promptline must stay fast however large a project grows: a user's model airplane of 43 pictures at 500 pixels per inch and a `document.json` of 62 MB made version 1.34.0 crawl, with steps of the agent of 17 to 111 s and a canvas that ran out of memory. This page says how Promptline measures that, what it measured, why it is slow, and what to change first.

## The benchmark

`test/bench/` makes projects of four sizes from numbers alone, opens each in the app as a user opens a file, and measures every operation that a user or the agent makes, in the main process and in the page. Nothing in it comes from a user: the pictures are drawn in the page, the chat is made up.

| Size | Pictures at 500 PPI | Paths | Plates | Printed on the O1 | Chat entries | File |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| S | 5 | 200 | 1 | 0 | 100 | 3.4 MB |
| M | 20 | 2,000 | 4 | 1 | 500 | 30 MB |
| L | 45 | 10,000 | 10 | 2 | 2,000 | 81 MB |
| XL | 90 | 20,000 | 20 | 4 | 2,000 | 162 MB |

- **The pictures:** four looks of 45 to 70 mm, three JPEGs and a PNG that is clear round its motif, each with the picture of 1024 pixels it came as. Every picture is a look with a comment of its own at its start and its end, so no two have the same bytes and each is decoded by itself. L holds 63 MB of pictures, as the user's airplane does.
- **The parts:** outlines with finger joints, holes and curves in groups of twenty, texts with their outlines, every tenth part scored. The check finds nothing in them, so a measurement is never of a list of findings.
- **The printed plates:** the last plates of the O1, with three passes for each picture (white, colour, varnish), what each mask covers measured already, the outlines cut after the print, and the three alignment marks.
- **The chat:** messages, tool calls, the pictures of the drawing and views, as `test/long-chat.ts` makes them; the app keeps at most 2,000 entries, so XL has as many as L.

### What it measures

Each operation runs in the build of the app in Electron, through Playwright, as the step *App* of the check runs it. For each it notes:

- **Time:** until the user sees the result: the canvas drew the change, the chat showed, the agent got its answer, a frame came.
- **CPU:** of the main process, the page and the GPU process, from `app.getAppMetrics()` and `process.cpuUsage()`; the busy time, script and layout of the page from the Chrome DevTools Protocol.
- **Stalls:** the longest time the main process didn't answer a timer of 5 ms, and the longest task of the page.
- **Frames:** the gaps between frames of the page while a drag, a zoom, a pan or a stream goes on.
- **Memory:** the working set of the page and of the GPU process, the resident memory and heap of the main process, the heap of the page.
- **IPC:** the bytes that the main process sends the page and gets from it, by channel, as V8 serializes them.

Three operations hold what grew with the square of the drawing before: `many` duplicates, groups and deletes 500 parts by the commands of the window, `count_fits` counts how many more of a part fit, and `import` brings in an SVG with half as many paths as the project has. Each takes its step back.

`--profile` records a profile of the CPU of the page and of the main process for the operations named, and lists the functions that took the most time, with and without what they called.

### How to run it

```sh
npm run build
npm run bench -- --size M --out ../bench-results
npm run bench -- --size L --size XL --out ../bench-results --recovery
npm run bench -- --size L --ops edit,drag --profile edit,drag
```

The results go into the folder given: `results.json` and a table in `results.md`, with each size's project, its app data and its profiles in a folder of its own. The app gets data, temp files and ports of its own (MCP 47998, phone 47999 unless `--mcp-port` and `--phone-port` say otherwise), a stand-in for xTool Studio that only notes the paths, and no model to make pictures sharp. `--recovery` waits for the copy that the app keeps every two minutes. A size takes 3 minutes (S) to 45 minutes (XL).

## The numbers

Measured on a laptop with an AMD Ryzen 5 150 with Radeon Graphics (12 threads) and 14 GB, Windows 11, Electron 45.6.1, with the window at 1600 × 1000, on the main branch after #533. Each number is one run on a computer that ran other tests at the same time; under such load the times of the guard grew up to two and a half times. So compare sizes and operations, not single milliseconds.

| Operation | S | M | L | XL |
| --- | ---: | ---: | ---: | ---: |
| Open the project, until drawn | 684 ms | 3.7 s | 14 s | 137 s |
| Open the project, until the chat shows | 767 ms | 3.8 s | 15 s | 138 s |
| Move a part in the window, until drawn | 112 ms | 952 ms | 6.4 s | 74 s |
| Undo / redo | 85 ms / 77 ms | 813 ms / 827 ms | 6.0 s / 6.5 s | 53 s / 56 s |
| run_tools, 1 change, until shown | 101 ms | 1.3 s | 8.2 s | 85 s |
| run_tools, 10 changes: answered / shown | 665 ms / 738 ms | 1.2 s / 8.4 s | 2.8 s / 64 s | 15 s / 642 s |
| run_tools, 50 changes: answered / shown | 3.1 s / 3.2 s | 6.4 s / 40 s | over 2 min | not run |
| render_preview | 79 ms | 193 ms | 798 ms | 2.4 s |
| check_document | 191 ms | 586 ms | 5.1 s | 12 s |
| Select all | 176 ms | 637 ms | 7.1 s | 58 s |
| Drag the selection: frames p95 / worst | 34 ms / 50 ms | 351 ms / 384 ms | 30 moves: over 2 min | not run |
| Drag a picture: frames p95 / worst | 17 ms / 33 ms | 351 ms / 367 ms | 30 moves: over 2 min | not run |
| Zoom, worst frame | 18 ms | 17 ms | 484 ms | 3.4 s |
| Pan for 2 s, worst frame | 18 ms | 18 ms | 317 ms | 1.7 s |
| Show another plate, worst | – | 767 ms | 7.1 s | a switch over 20 s |
| A change with the layers panel open | 98 ms | 931 ms | 14 s | 115 s |
| Chat tab shown again | 51 ms | 83 ms | 618 ms | 3.9 s |
| Typing in the chat, slowest key | 17 ms | 18 ms | 34 ms | 139 ms |
| Streaming an answer: page per piece | 5.2 ms | 5.8 ms | 11.5 ms | 43.7 ms |
| Open in xTool (.xs) | 389 ms | 1.3 s | 10 s | 69 s |
| Export SVG | 33 ms | 117 ms | 440 ms | 3.9 s |
| Export PNG (export_file) | 2.2 s | 2.2 s | 4.7 s | 10 s |
| Add a picture | 135 ms | 942 ms | 10 s | 57 s |
| Picture to 500 PPI: progress shown / done | 417 ms / 1.2 s | 1.0 s / 2.8 s | 10 s / 22 s | 58 s / 141 s |
| Mask of a print pass / its preview | – / – | 439 ms / 981 ms | 1.1 s / 1.2 s | 3.2 s / 1.5 s |
| Phone: paired / chat shown | 201 ms / 224 ms | 261 ms / 282 ms | 989 ms / 1.0 s | 2.4 s / 2.4 s |
| Save | 287 ms | 1.9 s | 46 s | 46 s |
| Open a second tab / switch tabs, worst | 280 ms / 103 ms | 2.1 s / 670 ms | 47 s / 7.4 s | 115 s / 42 s |
| Close the tabs | 144 ms | 735 ms | 9.0 s | 36 s |

| Main process and memory | S | M | L | XL |
| --- | ---: | ---: | ---: | ---: |
| Idle, 10 s: cores of main, page and GPU | 0.02 | 0.01 | 0.05 | 0.86 |
| Longest stall of the main process | 230 ms | 972 ms | 1.5 s | 4.9 s |
| Longest task of the page | 414 ms | 2.8 s | 34 s | 123 s |
| Memory of the page, most | 807 MB | 1608 MB | 2040 MB | 1674 MB |
| Memory of the main process, most | 328 MB | 683 MB | 997 MB | 972 MB |
| IPC to the page: open | 4.5 MB | 39.1 MB | 108.6 MB | 164.2 MB |
| IPC to the page: one move | 1 KB | 1 KB | 1 KB | 1 KB |
| IPC to the page: render_preview | 3.0 MB | 29.1 MB | 67.1 MB | 134.1 MB |
| IPC to the page: one mask of a pass | – | 4.0 MB | 569 KB | 569 KB |
| Recovery copy: main CPU / stall | 1.3 s / 31 ms | 3.8 s / 126 ms | 18 s / 629 ms | 31 s / 1.9 s |

XL ran without the two drags and without run_tools of fifty changes, which went past two minutes at L already. A step that went past its time is listed with that time. XL ran while the computer was busier: its fixed piece of work took 549 ms, against 190 to 230 ms for the other sizes, so its times are up to two and a half times longer than the project alone makes them.

What the numbers say:

- **Every change costs the page the more, the larger the project:** a move takes 112 ms with S, 952 ms with M, 6.4 s with L and 74 s with XL, and so do undo, redo and every step of the agent. The page does nothing else meanwhile: the canvas, the chat and the fields freeze.
- **The agent's steps pile up:** run_tools answers after 1.2 s with ten changes at M, and the window shows the last of them 8.4 s after it was asked, as it draws each change in turn at the cost of a move; at L, 64 s.
- **A drag stutters from M on, and stops at L:** a frame takes 351 ms at M instead of 17 ms, as the inspector reckons the price of the job again in each; at L, thirty moves of the mouse took more than two minutes.
- **Opening a large project freezes the window:** 14 s at L before the canvas shows anything, in one task.
- **Saving and a second tab take the longest:** 46 s to save L and 47 s to open it in a second tab, with the page busy for most of it.
- **Fast up to L:** typing in the chat, a frame or two a key, and Promptline does almost nothing while nothing happens. Zooming and panning keep 60 frames a second up to M, and the chat tab and the phone answer within 0.3 s up to M.
- **XL is past use:** ten changes of the agent take eleven minutes to show, a key takes 139 ms, and the page stays busy after opening, with 0.86 cores while nothing happens.

## Where the time goes

CPU profiles of the page and of the main process name the causes, at M for the pictures and at L for the number of objects. Each is in the code of main at #533.

1. **Each data URL is checked again in every operation.** `checkObject` (`src/shared/document/model.ts`) runs `^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$` over the `src`, `original` and `unscaled` of each picture that an operation touches, megabytes each time. `applyAll` checks every object it updates, and `plateDocument` (`src/shared/document/plates.ts`) moves every object of a plate by operations, so every plate's pictures are checked again whenever a plate's document is made. At M it took 55 % of the page's time for a move, 66 % for run_tools and 89 % for a drag, and 170 ms of each undo, redo and step that joins another in the main process.
2. **The boxes of all objects are worked out again on every paint.** `boxOf` (`src/shared/document/check.ts`) reads the path data of an object through a cache that empties itself after 4,000 strings (`KEPT`); L has 9,702 different paths, so every pass over the drawing reads every path again. `plateSummaries` asks the box of every object once for each plate, and again in each `plateDocument` (`plateObjects`, `plateOf` in `src/shared/document/plate-objects.ts`). At L that is 8.6 to 11 s of each paint, and 6 to 12 s of reading paths in a save or a tab switch.
3. **Every paint works out all panels anew.** With nothing selected, `showInspector` calls `priceOf`, which reckons each step of each device (`devicePrices`, `stepCosts`, `stepDocument`) with a `plateDocument` each: 96 % of each frame of a drag at M, 40 % of a move. `markTree` (`src/renderer/index.ts`) asks each group for its members, and `membersOf` (`src/renderer/tools/groups.ts`) looks through all objects for each group: 1.9 s of selecting all at L. The layers panel writes all its 178,947 elements again after each change.
4. **The page paints every change that it is sent, one after the other.** run_tools commits after each call and waits a fixed 40 ms (`livePause`, `src/main/mcp/run-tools.ts`), not for the page; the page takes each `document-changed` in turn and paints it whole. With a paint of 952 ms, ten changes take 8.4 s to show at M.
5. **The pixels of each picture are read from its header again and again.** `srcPixels` (`src/shared/document/sharpness.ts`) decodes the first 96 KB of a data URL with `atob` and `Uint8Array.from`, 3.7 ms a picture, and nothing keeps the result. The main process does it for every picture after every step of the history (`ppiStale`, `src/main/picture-ppi.ts`): 95 ms of the 125 ms of each call of run_tools at M. The page does it for every check (`leanDocument`, `src/shared/document/check.ts`), and the main process for `check_document`, where it stalls 1.0 s at L.
6. **The page paints a document that didn't change.** After a save, `#write` (`src/main/project.ts`) tells the page of the same document, and the page paints it whole: a second paint of about 27 s at L. A switch of tabs sends the tab's whole document, 235 MB at L for an open and three switches, and paints it whole: 7.4 s a switch.
7. **Opening decodes every picture on the page's thread before the first frame.** The first paint checks and decodes all pictures (`decodedOf`, `decodedHere` in `src/renderer/canvas/draw.ts`) in one task of 12 s at L.
8. **The pictures go wherever the document goes.** Pictures are data URLs in the document, so they are in the history, in each message to the page that carries their object, in each job of the work thread, in each copy for recovery and in each request of the main process to the page. render_preview sends the page 29 MB at M and 67 MB at L for a picture of 160 KB (`src/main/geometry.ts` and `src/main/page.ts` send the whole document); opening sends 109 MB at L.
9. **Saving packs the pictures as text.** The work thread writes `document.json` with indentation, 63 MB of base64 at L, and deflates it, though a JPEG doesn't get smaller: about 5 s of CPU at L (`packProject`, `src/shared/document/file.ts`).
10. **The copy for recovery is packed again every two minutes while a project has changes**, also when nothing changed since the last copy (`src/main/recovery.ts`): 3.8 s of CPU at M and 18 s at L.
11. **A growing answer of the agent is drawn whole for each piece.** `showDelta` (`src/renderer/index.ts`) renders the Markdown of the whole message again for every piece and reads `scrollHeight` after it, which lays out the chat: 5.8 ms of the page for each piece at M and 11.5 ms at L, and a third of the GPU while an answer streams.
12. **What a print pass covers is measured in the main process.** `coverMeasure` (`src/main/pass-cover.ts`) decodes the picture there (`decodePng`) and keeps four, which a plate of five printed pictures cycles through: the main process stalled 972 ms at M for a new mask.
13. **Opening in xTool Studio packs in the main process.** The `.xs` decodes base64 with `atob` in a loop and zips it there, and `#sentToXtool` (`src/main/project.ts`) hashes `JSON.stringify(document)` with all pictures to know whether the design changed: the main process stalled 479 ms at M, and the whole took 10 s at L.

## The fixes, ranked

By what they gain for the user with a large project, then by their risk. The first three are small changes of a few files each; together they take most of the time out of every change at M and at L.

1. **Check a data URL where it comes in, not in every operation.**
   - *Gain:* most of the time of every change at M, of each frame of a drag and of each switch of plate or tab: a move at M from 952 ms to about 400 ms; 170 ms of each undo in the main process.
   - *How:* `checkObject` checks the data URLs of a picture only where an update brings a new `src`, `original` or `unscaled`, and where a picture is added.
   - *Risk:* low, as opening checks the whole document. *Files:* `src/shared/document/model.ts`, `src/shared/document/operations.ts`. #532 changes this check: measure again after it.
2. **Keep the box of each object, and sort the objects onto plates in one pass.**
   - *Gain:* at L, 8.6 to 11 s of every paint, of every change, of a save and of a switch of tabs.
   - *How:* a `WeakMap` from each object to its box, as objects never change; `plateSummaries` and `plateDocument` take the objects of all plates from one pass over the drawing, kept by document.
   - *Risk:* low. *Files:* `src/shared/document/check.ts`, `src/shared/document/plate-objects.ts`, `src/shared/document/plates.ts`.
3. **Make the document of a plate without operations, and the price once per document.**
   - *Gain:* each frame of a drag back to 17 ms at M (from 351 ms), and 40 % of each change.
   - *How:* `plateDocument` moves the objects of its plate by their transforms directly, as they are checked already, and keeps the result by document and plate; `priceOf` keeps its prices by document; the inspector reckons the price after a drag, not in each frame.
   - *Risk:* low. *Files:* `src/shared/document/plates.ts`, `src/shared/document/price.ts`, `src/shared/document/step-job.ts`, `src/renderer/index.ts`.
4. **Paint the newest document once per frame, and let run_tools wait for the page.**
   - *Gain:* run_tools shows its last change about when it answers: at M from 8.4 s to about 1.2 s for ten changes, from 40 s to about 6.4 s for fifty; the window answers while the agent works.
   - *How:* the page takes all `document-changed` messages that wait and paints the newest in the next frame; `drawn` in `src/main/app.ts` waits until the page says it painted, at most a frame or two, instead of a fixed 40 ms. The user still watches each change come, at the frame rate.
   - *Risk:* medium, as the live progress must stay as visible as now. *Files:* `src/renderer/index.ts`, `src/renderer/document-stream.ts`, `src/main/app.ts`, `src/main/mcp/run-tools.ts`.
5. **The members of all groups in one pass, and the rows of the layers panel that are in view.**
   - *Gain:* 1.9 s of selecting all at L, and 7.5 s of each change at L with the panel open.
   - *How:* `markTree` and the inspector take a map from group to members, made once per document; the panel writes the rows in view and those that a change touched.
   - *Risk:* medium for the list, as selection, drag and drop and renaming move with it. *Files:* `src/renderer/tools/groups.ts`, `src/renderer/layers.ts`, `src/renderer/index.ts`.
6. **Keep the pixels of a picture once they are read.**
   - *Gain:* 95 ms of each step in the main process at M, 150 ms of each check of the page, the stall of check_document.
   - *How:* `srcPixels` keeps the size by the data URL, or the picture keeps its pixels beside its `src`; `ppiStale` asks only the pictures that the step changed.
   - *Risk:* low. *Files:* `src/shared/document/sharpness.ts`, `src/shared/document/check.ts`, `src/main/picture-ppi.ts`. #532 changes these.
7. **Paint only what changed.**
   - *Gain:* the second paint of a save, 27 s at L; most of a switch of tabs (7.4 s at L).
   - *How:* the page skips the paint when the document is the one it shows, and updates the title alone; it keeps what it worked out for each tab, and the main process sends a tab's document only once.
   - *Risk:* medium. *Files:* `src/main/project.ts`, `src/main/document-tabs.ts`, `src/renderer/index.ts`.
8. **Draw the canvas before its pictures are decoded.**
   - *Gain:* opening L shows the drawing within a second or two instead of 14 s.
   - *How:* the outlines first, each picture as it is decoded off the page's thread at the size the view shows; #532 does this with its cache of pictures.
   - *Risk:* medium. *Files:* `src/renderer/canvas/`. In #532.
9. **Put the pictures outside the document,** as the next section says.
   - *Gain:* the bytes of the pictures leave the history, the IPC, the jobs, the copies for recovery and the requests to the page; render_preview, the masks, the steps that change a picture, saving and opening get cheaper, and memory shrinks by at least two copies of all pictures. It makes 1 and 6 moot.
   - *Risk:* high: a new format of the project file, and every place that reads pixels. *Files:* see below.
10. **Draw a growing answer once per frame, and only its last block.**
    - *Gain:* the page's work while an answer streams, from 5.8 ms a piece at M to well under 1 ms; much of the GPU's third.
    - *How:* `showDelta` gathers the pieces of a frame, renders the Markdown of the last paragraph alone and keeps the finished ones, and reads `scrollHeight` once per frame.
    - *Risk:* low. *Files:* `src/renderer/index.ts`.
11. **Keep a copy for recovery only when the project changed since the last copy.**
    - *Gain:* 3.8 s of CPU at M and 18 s at L, every two minutes while the user does something else.
    - *How:* the keeper remembers the revisions of the tabs it packed and packs nothing while they are the same.
    - *Risk:* low. *Files:* `src/main/recovery.ts`.
12. **Pack without indentation, and store what doesn't shrink.**
    - *Gain:* a few seconds of each save and each copy for recovery at L, until 9 makes it moot.
    - *How:* `document.json` without indentation, at a lower level of deflate; any reader of JSON reads it as before.
    - *Risk:* low. *Files:* `src/shared/document/file.ts`.
13. **Measure the masks of print passes in the work thread.**
    - *Gain:* the stall of the main process for a new mask (972 ms at M) and the picture sent again for each mask.
    - *How:* the work thread decodes and shrinks the picture; the keeper keeps as many small pictures as the plate prints.
    - *Risk:* low. *Files:* `src/main/pass-cover.ts`, `src/main/work/`.
14. **Pack the `.xs` in the work thread, and know a changed design by its revision.**
    - *Gain:* the stall of opening in xTool Studio (479 ms at M), and most of its 10 s at L.
    - *Risk:* low. *Files:* `src/shared/document/xs.ts`, `src/main/project.ts`.
15. **Inspect a large selection once.**
    - *Gain:* about 2 s of each paint with all 10,165 objects of L selected (`joinable`, `stacked`, `boxOfIds`).
    - *How:* the inspector keeps what it worked out by document and selection.
    - *Risk:* low. *Files:* `src/renderer/inspector.ts`, `src/shared/document/join.ts`, `src/shared/document/measure.ts`.
16. **Make each step of a large drawing cheap beyond its paint, and the first plate question after opening.**
    - *Gain:* at L, a part moved, added or taken away shows in 49 ms instead of 182 to 199 ms while the chat shows, and in 115 to 132 ms instead of 232 to 282 ms with the inspector open; the page works 0.6 s instead of 2.2 s for eleven such steps. The first open_in_xtool after opening L holds the main process for 50 ms instead of 306 ms, the first put_picture_on_part for 126 ms instead of 325 ms. Path data reads three times faster for boxes, lengths and the check.
    - *How:* the plates keep the document of each plate while its objects and their layers stay the same (`plateInputs`, `src/shared/document/plates.ts`), each object keeps its plate, and the prices of the steps compare what they depend on instead of the whole drawing; while the inspector hides, the page skips the time of the job and the order of the cuts too, but not the lengths, which keep the length of each path for a selection of all.
    - *Boxes and path data:* the work thread that opens a project works out the box of every object after it answers, and the main process takes them in (`openedBoxes`, `seedBoxes`). `outlineOf` and `parsePath` read the path data by character codes (`src/shared/document/path-tokens.ts`), as the canvas does since #612, to the same numbers as the old readers, which a test compares on thousands of random paths.
    - *Left:* the order of the cuts, which the inspector asks after each step while it shows (15 to 30 ms at L), stays as it was: after a small move, the order of before guided the new one only up to the part moved in half of the tries, which saved nothing.
    - *Risk:* low, as every result is the same as worked out anew. *Files:* `src/shared/document/`, `src/main/work/jobs.ts`, `src/main/project.ts`, `src/renderer/inspector.ts`.

## Pictures outside the document

Today a picture is a data URL in the document: `src`, `original` and `unscaled` hold its bytes as base64, a third larger than the file. The document of L is 63 MB of pictures and 1 MB of everything else. So every copy of the document and every message that carries a picture carries megabytes, and every place that checks or reads a picture reads them again.

### The store

The main process keeps the bytes of each picture once, by the SHA-256 of its bytes, and the document keeps only that key:

```json
{ "kind": "image", "src": "picture:3f7a…c21e", "pixels": [1378, 984], "width": 70, "height": 50 }
```

- **The page** loads a picture by its key from a protocol of the app (`picture:` registered with `protocol.handle`), which answers with the bytes and lets Chromium cache them for good, as a key never changes its bytes. The canvas decodes it off its thread, as #532 does.
- **The phone** gets it from `/picture/<key>`, cached for good.
- **The history** keeps keys, so undo and redo of a picture's step hold no copies; the store keeps every picture that a step of any tab's history, the clipboard, the chat or a closed tab can bring back, and forgets the others when a project is closed.
- **A step** that makes a new picture, such as 500 PPI or a cut-out, puts its bytes in the store and changes the key.
- **The check** reads `pixels` instead of the header, and checks a key of 64 characters instead of a data URL.
- **The work thread** gets the bytes of the pictures that a job needs, once, by key, and keeps them.
- **The tools of the agent** take a data URL or a file as now and put it in the store; `get_document` shows keys; the exports and the `.xs` write the bytes as they are, without base64.

### The file

A project file of the next format, 3, keeps each picture as a file of its own in the zip, stored as it is, as a JPEG or a PNG is compressed already:

```text
manifest.json        {"format": "promptline", "version": 3, …}
document.json        the pictures as keys
chat.json            the pictures of the chat as keys too
pictures/3f7a…c21e.jpg
pictures/9b02…7d4a.png
```

- **Saving** writes `document.json` and the pictures that the file doesn't have yet; as the pictures need no base64 and no deflate, it writes 63 MB at the speed of the disk.
- **The copy for recovery** has the same format, and writes only the pictures it doesn't have.
- **A picture used twice**, in the drawing and in the chat, is in the file once.

### Old projects

- **Opening** a project of the format 2 runs one step more of `src/shared/document/migrations.ts`: each data URL of the document and of the chat becomes a key, its bytes go into the store, its pixels are read once. That is a base64 decode and a hash of 63 MB for L, well under a second, and the drawing is the same.
- **Saving** writes the format 3. An older Promptline refuses the file with its word that a newer Promptline reads it, as it does for any newer format; as Promptline updates itself, a user meets that only with a second computer that didn't update yet.
- **Exporting** for another tool stays as it is: SVG, PDF and `.xs` get the bytes.

### What it touches

`src/shared/document/model.ts` (the picture, its check), `src/shared/document/file.ts` and `src/shared/document/migrations.ts` (the format), a new store in `src/main/` with its protocol, `src/main/document-feed.ts` and `src/shared/document/patch.ts` (nothing changes there but the size), `src/renderer/canvas/` (loading by key), `src/main/phone/` (serving by key), `src/main/work/` (the bytes for a job), `src/shared/document/xs.ts` and the SVG export, the tools of `src/main/mcp/` that read or make pixels (500 PPI, cut-outs, depth maps, print passes, tracing), and the chat log. It is a change of several weeks, worth it after the fixes 1 to 8, which take most of the time away sooner.

## The 3D view and SolidCraft

The project L of the audit of the 3D view: 10,190 objects on 10 plates, 45 pictures at 500 PPI on panels, either 500 parts placed by an assembly or all 10,045 parts flat as on their plates. A build in SolidCraft runs against the stand-in of SolidCraft of the tests, which answers each measurement with the bodies of the parts, so that the times are those of Promptline alone. Measured on the laptop of [the numbers](#the-numbers), main at #600 against the change that looks only at the parts near each part, the better of two or three runs that alternated.

| Operation | Before | After |
| --- | ---: | ---: |
| A build in SolidCraft again after an edit, 500 parts placed: nothing to build anew / a picture changed | 169 ms / 173 ms | 48 ms / 55 ms |
| The same, 10,045 parts flat | 1.5–2.5 s / 1.5 s | 243 ms / 250 ms |
| The check of a build of 80 boxes with finger joints, 480 parts, again / after a lid lifted | 507 ms / 583 ms | 55 ms / 71 ms |
| The 3D view of the flat design: opened, until the first frame / the page busy | 2.5 s / 2.9 s | 1.8 s / 1.4 s |
| A part moved with the view open, until shown / the page busy | 1.9 s / 1.7 s | 647 ms / 425 ms |
| What the view gets by IPC after that move | 8.6 MB, 215 ms | 1 KB, 43 ms |
| The parts moved apart, `apartMoves`: 10,000 apart / 10,000 pieces of a puzzle that touch / a random 3,000 | 850 ms / 16 s / 12 s | 88 ms / 110 ms / 545 ms |

- **Each part looks at the parts near it:** `apartMoves` (`src/shared/solid/apart.ts`), the fit of each part (`partFits`, `src/shared/solid/fit.ts`) and the parts that move in holes (`freeMoves`, `src/shared/solid/moves.ts`) take the parts round a part from a grid of their boxes (`src/shared/solid/near.ts`), where each tested every other part. Property tests hold their results to those of the code before, kept in `test/solid-apart-reference.ts` and `test/solid-fit-reference.ts`.
- **The fit of a part is kept** while it, the thickness and the parts round it, where they lie, stay the same, as the fits of the holes were already.
- **A picture is known by a hash** worked out once for each picture, in the key of each part of a build (`partSignature`, `src/main/solidcraft/build.ts`), where the key read all the bytes of its pictures each time: 100 ms of each build with 45 pictures. A changed picture changes the key as before.
- **The 3D view gets the parts that changed** (`src/shared/solid/model-delta.ts`): the main process keeps the last model that it sent each window, and sends each part that the window has by its place in that model.
- **The parts come apart only when the slider moves:** while the view shows the model assembled, it doesn't work out the ways of the parts, which took the page more than a second when it opened the flat design and a tenth of a second after each edit.
- **The 3D pictures of a guide are written in a worker** (`src/renderer/canvas-file.ts`): on the thread of the page, Chromium writes a canvas as a file only while the page rests, and starts after a second where it never does. So the 37 pictures of a car of 156 parts took 2 s in a page at rest and 45 s in one with 20 ms of work in each frame, such as an answer that streams or a live video; now they take 2.2 and 2.8 s. Nothing on the window's thread writes a canvas by `toBlob` or `convertToBlob` any more but where the worker fails.
- **What is left** of a move with the view open is the paint of the canvas (`showInspector`, `cutOrder`), not the 3D view, whose own work after a move is about 10 ms.

## The guard

`npm run bench:guard` opens the project of size M in the build, measures what the user waits for most, and fails where an operation takes longer than its budget: about three times what it took on the machine that measured the budgets, so that a change that makes an operation three times slower fails, and a slow runner of the CI doesn't.

| What | Budget | Quiet | Under load | Runner of GitHub |
| --- | ---: | ---: | ---: | ---: |
| `openMs`: from asking to open the project until the canvas drew it | 3 s | 797 ms | 1.7 s | 707 ms – 1.1 s |
| `openChatMs`: until its chat of 500 entries showed | 3.5 s | 880 ms | 1.7 s | 814 ms – 1.3 s |
| `editMs`: a part moved in the window, until drawn, the middle of three | 500 ms | 61 ms | 77 ms | 107–204 ms |
| `editIpcKb`: what that move sends the page | 64 KB | 1 KB | 1 KB | 1 KB |
| `addMs`: a part added in the window beside the one moved, until drawn, the middle of three | 500 ms | 60 ms | – | 147–206 ms |
| `selectAllMs`: everything selected with the keys, until the canvas and the panels showed it | 500 ms | 49 ms | 65 ms | 104–222 ms |
| `dragFrameMs`: a group of parts dragged over the canvas, a move each frame, the 95th percentile of its frames | 300 ms | 18 ms | 34 ms | 50–133 ms |
| `runTools10Ms`: run_tools with ten changes, until the agent has its answer | 1.5 s | 476 ms | 470 ms | 402–458 ms |
| `runTools10ShownMs`: the same, until the window shows the last change | 2 s | 505 ms | 514 ms | 586–855 ms |
| `renderPreviewMs`: render_preview, the better of two | 250 ms | 57 ms | 131 ms | 56–99 ms |
| `chatOpenMs`: the chat shown again by its tab, the middle of three | 200 ms | 52 ms | 69 ms | 39–91 ms |
| `keyMaxMs`: the slowest key typed in the chat | 100 ms | 17 ms | 25 ms | 25–55 ms |
| `idleCores`: main process, page and GPU while nothing happens | 0.15 | 0.02 | 0.01 | 0.01–0.02 |
| `tracedMs`: a path of a megabyte of data added while the chat shows, as a traced photo brings, until drawn, the middle of three | 2 s | 326–362 ms | – | 463–835 ms |

Measured on the main branch after #576:

- **Quiet and under load:** on the laptop of [the numbers](#the-numbers). The quiet run took the fixed piece of work in 190 ms, so its budgets counted once; the run under load, while other tests ran, took it in 251 ms, so its budgets of time counted 1.32 times, and it passed too.
- **Runner of GitHub:** the lowest and the highest of eleven runs of the workflow *Performance* since #576, those of an added part of the last three, since #602. The runners took the fixed piece of work in 128 to 231 ms, so that their budgets of time counted 1 to 1.22 times.
- **An added part** came with #602 and was measured in a later quiet run on the laptop, which took the fixed piece of work in 189 ms.
- **A traced photo** came with the change that reads new path data fast, and was measured in two quiet runs on the laptop, whose fixed piece of work took 191 and 200 ms. The main branch before it took 561 and 598 ms: it read the megabyte twice with CanvasKit's own reader, for the box and for the drawing, and reckoned the price of the hidden inspector. Four runs of the workflow *Performance* on its pull request took 463 to 835 ms, so its budget is about two and a half times the slowest of them. What is left of the 326 to 362 ms is mostly the length of the new outline for the time of the job on the plates, and its box for the steps of the devices, read by `parsePath` and `outlineOf` of `src/shared/document/`.
- **What waits for frames** takes up to four and a half times as long on a runner of GitHub as on the laptop, an edit, an added part and everything selected, and a drag's frames up to seven times. The runner draws without a graphics card, and the fixed piece of work, which measures the processor, doesn't see that. So these budgets are at least two and a half times the slowest run on a runner, more than three times the laptop: with the budget of 100 ms that came with #576, a drag's frames of 133 ms failed on a slow runner.
- **Opening the project** varied the most on the laptop, from 0.8 to 1.7 s in runs that were quiet or nearly so, so its budgets are about three times the middle of those.
- **An operation of a frame or two,** such as a key or the chat shown again, has a budget of more than three times, as frames come in steps of 17 ms.

How the budgets stay fair to a slow machine and keep what the fixes gained:

- **A slower machine** gets more time: the guard times a fixed piece of work first, and multiplies each budget of time by how much longer it takes than on the machine of the budgets, up to four times. The bytes of IPC and the idle CPU don't scale.
- **The budgets follow the fixes:** once a fix of the list makes an operation faster, its budget comes down to three times the new time, so that the guard holds what the fix gained. The fixes #542, #548, #549, #553, #554, #559, #565, #570 and #576 made opening the project four times faster, an edit fifteen times, the ten changes of the agent three times until answered and sixteen times until shown, render_preview and the chat shown again twice. Their budgets came down from 12 s, 12 s, 3 s, 4 s, 25 s, 500 ms and 400 ms. Selecting everything and the drag got their budgets with #576, an added part with #602, a traced photo with the change that reads new path data fast. The bytes of an edit, a key and the idle CPU kept their budgets, as no fix changed them.
- **It takes about 25 s** here, up to 100 s under load, and 30 to 40 s on a runner of GitHub, in a job of about a minute, longer than the step *App* of the check has left of its 15 minutes, so it is a step of its own: `performanceGuardSteps` in `test/bench/guard.mjs` runs it in an app already started too.

### In the CI

The workflow *Performance*, `.github/workflows/performance.yml`, a workflow of the project's own, runs the guard on every pull request, and by hand, in a job set up as the job *check (node)* of `ci.yml` sets up the app, since `scripts/check.sh` belongs to the blueprint. Its check *performance (M)* fails where a number goes over its budget. `--report` of the guard writes each number against its budget on the runner as Markdown: the job shows it in its summary and keeps it as the artifact `pr-report-performance`, which the PR coach shows in its comment as the part *The speed with a large project*, quiet while every number stays within its budget.

It only reports: *performance (M)* is no required check of `main`. The bots of the blueprint follow only the workflows of the project that the answer `test_workflows` of `.copier-answers.yml` names, and it names none, so the flaky-test bot would not run a failed job of the guard again, the bot for cancelled checks would not start a cancelled one again, and a failure would not move the line of the branch bot on, which would wait for its schedule, every six hours. Once an update of the blueprint names *Performance* there, and its runs stay well within their budgets, `required_checks` of `[branch]` in `.github/repository.project.toml` can name it. Until then, its failure stops no merge by itself: look at its summary before a pull request merges, and run the guard on your machine against `main` to tell a slower change from a slower runner.
