---
description: "How fast Promptline is with a large project, against version 1.34: the budgets that the CI holds, the numbers of a drawing of 10,000 parts, what made it slow and which change ended it, what is left, the 3D view and SolidCraft, and the benchmark behind the numbers."
---

# Performance with large projects

Promptline must stay fast however large a project grows. In version 1.34 it didn't: the model airplane of a user, 43 pictures at 500 pixels per inch and 62 MB of data, made it crawl. Since then a benchmark of large projects measures every operation, about twenty changes made them faster, and a guard in the CI fails where one becomes slow again.

This page says how fast Promptline is now, what made it slow, what is left to do and how it is measured.

## How fast it is

The numbers are of a laptop with an AMD Ryzen 5 150 with Radeon Graphics (12 threads) and 14 GB, on Windows 11. Each time runs until the user sees the result. The column *1.34* is the same operation in that version; it was measured while the laptop ran other tests too, which made its times up to two and a half times longer.

A project of size M, with 2,000 paths, 20 pictures at 500 PPI on 4 plates and a chat of 500 entries, as [the guard](#the-guard) measures it:

| Operation | Now | 1.34 |
| --- | ---: | ---: |
| Open the project, until it is drawn | 0.8 s before [it opened in parts](#how-a-large-project-opens) | 3.7 s |
| Open the project, until its chat shows | 0.9 s before that | 3.8 s |
| Move a part | 61 ms | 952 ms |
| Add a part | 60 ms | not measured |
| Select everything | 49 ms | 637 ms |
| Drag parts: 95 % of the frames within | 18 ms | 351 ms |
| Ten changes of the agent, until it has its answer | 0.5 s | 1.2 s |
| Ten changes of the agent, until the last one shows | 0.5 s | 8.4 s |
| A preview for the agent | 57 ms | 193 ms |
| Show the chat again | 52 ms | 83 ms |
| The slowest key typed in the chat | 17 ms | 18 ms |

A project of size L, with 10,000 paths, 45 pictures on 10 plates and a chat of 2,000 entries. The guard doesn't open it; each number is of the pull request that changed the operation last:

| Operation | Now | 1.34 | Measured in |
| --- | ---: | ---: | --- |
| Open the project, until it is drawn | 8 to 11 s before [it opened in parts](#how-a-large-project-opens) | 14 s | [#576](https://github.com/Dennis-Otto/promptline/pull/576), [#581](https://github.com/Dennis-Otto/promptline/pull/581) |
| Move, add or remove a part, the chat shown | 49 ms | 6.4 s | [#621](https://github.com/Dennis-Otto/promptline/pull/621) |
| The same, the inspector shown | 115 to 132 ms | 6.4 s | [#621](https://github.com/Dennis-Otto/promptline/pull/621) |
| Select everything | 118 ms | 7.1 s | [#576](https://github.com/Dennis-Otto/promptline/pull/576) |
| Drag 20 parts: 95 % of the frames within | 67 to 83 ms | over 2 minutes for 30 moves | [#576](https://github.com/Dennis-Otto/promptline/pull/576) |
| Show the panel of the layers | 134 ms | 8.8 s, just before the change | [#576](https://github.com/Dennis-Otto/promptline/pull/576) |
| Show another plate | 290 to 338 ms | 7.1 s | [#576](https://github.com/Dennis-Otto/promptline/pull/576) |
| Switch to another tab | 61 to 97 ms | 7.4 s | [#576](https://github.com/Dennis-Otto/promptline/pull/576) |
| Save | 2.1 s | 46 s | [#548](https://github.com/Dennis-Otto/promptline/pull/548) |
| Open a plate in xTool Studio | 1.1 to 1.3 s | 10 s | [#581](https://github.com/Dennis-Otto/promptline/pull/581) |

Size XL, twice as large as L, took 137 s to open in 1.34, on the laptop; [below](#how-a-large-project-opens) is what it takes now on a desktop computer. The full tables of 1.34, with the sizes S and XL, the memory and the bytes sent to the page, stand in [this page as version 1.46 had it](https://github.com/Dennis-Otto/promptline/blob/v1.46.0/docs/performance.md).

### What the review of December 2026 brought

In December 2026 every line of Promptline was read, with an eye to what is slow. These times are of a desktop computer with an AMD Ryzen 9 5950X and 64 GB, the version before and the one after measured one after the other, so compare them with each other alone, not with those of the laptop above.

| Operation | Size | Before | After |
| --- | --- | ---: | ---: |
| Open the project, until it is drawn | L | 2.5 s | 1.9 s |
| Move a part, until it shows | L | 131 ms | 90 ms |
| Import an SVG of half as many paths, until it shows | L | 1.4 s | 0.6 s |
| The same: no window answers for | L | 1.1 s | 0.2 s |
| Count how many more of a part fit | L | 29.5 s | 0.9 s |
| The same: no window answers for | L | 29.5 s | 23 ms |
| Duplicate 500 parts | M | 848 ms | 96 ms |
| Group them | M | 148 ms | 65 ms |
| Delete them | M | 65 ms | 32 ms |

Duplicating 500 parts at size L froze the window for more than a minute before, and takes 0.2 s now. The rest of [the guard](#the-guard)'s operations stayed as fast as they were.

### How a large project opens

A project shows as soon as the window has its document: the canvas draws it in parts, each as much as a frame or two may take, and answers clicks, zooms and steps between them. The panels, such as the bar of the plates with its times, show it once, when all is known. [Decision NNNN](decisions/NNNN-a-large-project-opens-in-parts.md) says why.

These times are of the desktop computer of [the review](#what-the-review-of-december-2026-brought), version 1.48 and the change after it by turns, each the best of three to five runs. Other tests kept the computer busy meanwhile, 31 to 95 % of it. *At a quarter* holds every process of Promptline still for three quarters of the time, 6 of every 8 ms: the page and the main process, their threads and the one that draws, which the brake of the DevTools would leave as fast as they are. That is slower than the laptop above, whose fixed piece of work of [the guard](#the-guard) takes a quarter of the 0.7 s that it takes there.

| From opening the project | Size | Before | After | Before, at a quarter | After, at a quarter |
| --- | --- | ---: | ---: | ---: | ---: |
| Until the first of the drawing shows | M | 0.95 s | 0.41 s | 2.4 s | 0.9 s |
| | L | 2.3 s | 0.64 s | 6.4 s | 1.4 s |
| | XL | 5.3 s | 1.1 s | 12.0 s | 2.5 s |
| Until all of it is drawn | M | 0.95 s | 0.71 s | 2.4 s | 1.9 s |
| | L | 2.3 s | 1.2 s | 6.4 s | 3.3 s |
| | XL | 5.3 s | 2.3 s | 12.0 s | 5.3 s |
| Until its pictures are sharp too | L | 3.2 s | 1.4 s | 8.4 s | 3.3 s |
| Until a click on a part answered | L | 2.5 s | 0.8 s | 6.9 s | 2.0 s |
| The longest that the page was busy at once | M | 549 ms | 165 ms | 1.4 s | 0.29 s |
| | L | 1.5 s | 202 ms | 4.3 s | 0.45 s |
| | XL | 3.6 s | 297 ms | 7.9 s | 0.69 s |
| Memory of all processes of Promptline, the most | L | 2.0 GB | 1.8 GB | | |
| | XL | 3.0 GB | 2.7 GB | | |

- **By a double click** on the file of size L, with the app itself still to start, the first of the drawing shows after 1.5 s instead of 3.3 s, and all of it after 2.1 s.
- **Without a graphics card** it is as fast: the first of size L shows after 0.6 s instead of 2.8 s, all of it after 1.3 s.
- **With the brake of the DevTools** at a rate of 4, which slows the page's own thread alone, and more than that on a computer as busy as this one was, the first of size L shows after 1.3 s instead of 15 s, all of it after 10 s.
- **Where the time goes now,** at size L until the first of the drawing shows: 0.3 s in the thread that reads the file, 0.15 s in the main process, which takes the document and sends it on, and 0.2 s in the page, which makes objects of it and draws the first part. The rest of the drawing takes 0.6 s more, half of it CanvasKit's own work with 10,000 paths.
- **A click before the boxes came,** within the first moments of a project of size XL, still reads the paths itself: up to a second at a quarter of the speed.

## What made it slow

Profiles of 1.34 named the causes. Most came down to one thing: each step read the whole drawing again, its pictures included.

| What made it slow | What changed | In |
| --- | --- | --- |
| Each operation checked the data of every picture anew | An object is checked once, a picture only where its data changed | [#532](https://github.com/Dennis-Otto/promptline/pull/532), [#559](https://github.com/Dennis-Otto/promptline/pull/559) |
| Each drawing worked out the box of every object, once for each plate | Each object keeps its box, and one pass sorts all objects onto the plates | [#542](https://github.com/Dennis-Otto/promptline/pull/542) |
| Each frame reckoned the price of the job | The price is reckoned once for a drawing, and only while the inspector shows | [#559](https://github.com/Dennis-Otto/promptline/pull/559), [#576](https://github.com/Dennis-Otto/promptline/pull/576), [#612](https://github.com/Dennis-Otto/promptline/pull/612) |
| Every step drew the whole canvas again | The canvas draws the part where something moved, came or went | [#576](https://github.com/Dennis-Otto/promptline/pull/576), [#602](https://github.com/Dennis-Otto/promptline/pull/602) |
| The canvas decoded every picture whole, before it showed anything | A worker decodes each picture at the size that the view shows | [#532](https://github.com/Dennis-Otto/promptline/pull/532) |
| The window drew each change of the agent in turn, and fell behind | It draws the newest one, once for each frame | [#549](https://github.com/Dennis-Otto/promptline/pull/549), [#576](https://github.com/Dennis-Otto/promptline/pull/576) |
| The panel of the layers wrote every row after every step | It writes the rows in view and those that changed | [#576](https://github.com/Dennis-Otto/promptline/pull/576) |
| A preview for the agent sent the window the whole drawing | It sends what differs from the drawing that the window has | [#549](https://github.com/Dennis-Otto/promptline/pull/549) |
| A tab shown again got its whole drawing and chat | It gets what came since | [#542](https://github.com/Dennis-Otto/promptline/pull/542), [#565](https://github.com/Dennis-Otto/promptline/pull/565) |
| A growing answer of the agent was drawn whole for each word | Only its last block is drawn, once for each frame | [#549](https://github.com/Dennis-Otto/promptline/pull/549) |
| The project file kept its pictures as text, packed anew at each save | Each picture is an entry of its own, stored as it is ([decision 0548](decisions/0548-the-project-file-keeps-each-picture-as-an-entry-of-its-own.md)) | [#548](https://github.com/Dennis-Otto/promptline/pull/548) |
| The copy after a crash was packed every two minutes | It is packed only when something changed | [#542](https://github.com/Dennis-Otto/promptline/pull/542) |
| The files for xTool Studio and the masks of print passes held up the app | Threads beside the main process make them | [#547](https://github.com/Dennis-Otto/promptline/pull/547), [#581](https://github.com/Dennis-Otto/promptline/pull/581) |
| Work on the pixels of a picture froze the window | A worker of its own does it ([decision 0577](decisions/0577-the-work-on-pictures-runs-in-a-worker-of-its-own.md)) | [#577](https://github.com/Dennis-Otto/promptline/pull/577) |
| New path data was read twice, by a slow reader | It is read once, by a reader of Promptline's own | [#612](https://github.com/Dennis-Otto/promptline/pull/612), [#621](https://github.com/Dennis-Otto/promptline/pull/621) |
| Opening read the file in the slowest ways, copied the drawing object by object from thread to thread, and drew all of it with all its panels in one go | The thread reads what it wrote only once and works ahead, the drawing travels as text, and the canvas draws it in parts | This page, [above](#how-a-large-project-opens) |
| Paths with arcs, such as rounded corners, went to CanvasKit's slow reader | Promptline's own reader works out the arcs as well, to the last bit | The same |
| A canvas without a graphics card drew the picture that it keeps of a drawing pixel by pixel, 140 ms for each frame of a drag | It copies the pixels, in 3 ms | The same |
| A new drawing asked every object again which plate it lies on | Plates, boxes and prices stay where a step left them alone | [#621](https://github.com/Dennis-Otto/promptline/pull/621) |

Every one of these changes gives the same drawing, the same files and the same findings of the check as before, which tests compare.

## What is left

- **Opening a large project, the rest of it.** At size L the first of it shows after 0.6 s on a desktop computer, and after 0.4 s where the same drawing has no pictures: they come from the file into the window as text, with the drawing. The drawing could go first and its pictures after it, but every step on a picture, an export and a copy would have to wait for them. A project that comes back after a crash still draws at once, as does a tab chosen before all of its drawing was drawn.
- **The order of the cuts.** While the inspector shows, it reckons the best order after each step, 15 to 30 ms at L. Starting from the order before saved nothing, as a small move changes most of the way.
- **Pictures in memory.** The drawing holds each picture as text in memory. [Decision 0548](decisions/0548-the-project-file-keeps-each-picture-as-an-entry-of-its-own.md) says why it stays so for now: a step sends the window only the pictures that it changed.
- **A new picture.** A step that brings one sends it whole to the window, close to a megabyte at 500 PPI.

## The 3D view and SolidCraft

The project L of the audit of the 3D view: 10,190 objects on 10 plates, 45 pictures at 500 PPI on panels, either 500 parts placed by an assembly or all 10,045 parts flat as on their plates. A build in SolidCraft runs against the stand-in of SolidCraft of the tests, which answers each measurement with the bodies of the parts, so that the times are those of Promptline alone. Measured on [the same laptop](#how-fast-it-is), main at #600 against the change that looks only at the parts near each part, the better of two or three runs that alternated.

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
- **The parts are put together off the page:** *Assemble in 3D* asks the main process (`src/main/assemble.ts`), whose thread does it with the job of the chat's `assemble_parts`. On the page, 150 parts held the window for half a second to a second, and 500 for up to 4 seconds.
- **The 3D pictures of a guide are written in a worker** (`src/renderer/canvas-file.ts`): on the thread of the page, Chromium writes a canvas as a file only while the page rests, and starts after a second where it never does. So the 37 pictures of a car of 156 parts took 2 s in a page at rest and 45 s in one with 20 ms of work in each frame, such as an answer that streams or a live video; now they take 2.2 and 2.8 s. Nothing on the window's thread writes a canvas by `toBlob` or `convertToBlob` any more but where the worker fails.
- **What is left** of a move with the view open is the paint of the canvas (`showInspector`, `cutOrder`), not the 3D view, whose own work after a move is about 10 ms.

## The guard

`npm run bench:guard` opens the project of size M in the build, measures what the user waits for most, and fails where an operation takes longer than its budget: about three times what it took on the machine that measured the budgets, so that a change that makes an operation three times slower fails, and a slow runner of the CI doesn't.

| What | Budget | Quiet | Under load | Runner of GitHub |
| --- | ---: | ---: | ---: | ---: |
| `openFirstMs`: from asking to open the project until the canvas drew the first of it | 1.5 s | 391 ms | 940 ms | – |
| `openMs`: until it drew all of it | 2 s | 474 ms | 1.2 s | – |
| `openTaskMs`: the longest that the page was busy at once until the panels showed it too | 750 ms | 133 ms | 228 ms | – |
| `openChatMs`: until its chat of 500 entries showed | 2 s | 461 ms | 1.1 s | – |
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

- **Quiet and under load:** on [the laptop above](#how-fast-it-is). The quiet run took the fixed piece of work in 190 ms, so its budgets counted once; the run under load, while other tests ran, took it in 251 ms, so its budgets of time counted 1.32 times, and it passed too.
- **Runner of GitHub:** the lowest and the highest of eleven runs of the workflow *Performance* since #576, those of an added part of the last three, since #602. The runners took the fixed piece of work in 128 to 231 ms, so that their budgets of time counted 1 to 1.22 times.
- **An added part** came with #602 and was measured in a later quiet run on the laptop, which took the fixed piece of work in 189 ms.
- **A traced photo** came with the change that reads new path data fast, and was measured in two quiet runs on the laptop, whose fixed piece of work took 191 and 200 ms. The main branch before it took 561 and 598 ms: it read the megabyte twice with CanvasKit's own reader, for the box and for the drawing, and reckoned the price of the hidden inspector. Four runs of the workflow *Performance* on its pull request took 463 to 835 ms, so its budget is about two and a half times the slowest of them. What is left of the 326 to 362 ms is mostly the length of the new outline for the time of the job on the plates, and its box for the steps of the devices, read by `parsePath` and `outlineOf` of `src/shared/document/`.
- **What waits for frames** takes up to four and a half times as long on a runner of GitHub as on the laptop, an edit, an added part and everything selected, and a drag's frames up to seven times. The runner draws without a graphics card, and the fixed piece of work, which measures the processor, doesn't see that. So these budgets are at least two and a half times the slowest run on a runner, more than three times the laptop: with the budget of 100 ms that came with #576, a drag's frames of 133 ms failed on a slow runner.
- **Without a graphics card,** as on a runner of GitHub, CanvasKit draws the canvas in software, on the processor. Chromium may offer a WebGL there that the processor computes too, by SwiftShader, and the canvas took it where it came in time. A traced photo then took 1.7 to 3.3 s on a runner, against 0.3 to 0.5 s in software: small on the screen, as here, three of them are 3.3 million corners for a graphics card, which the processor computed one by one. Which of the two drew was a race at the start of the app, so `tracedMs` was slow in about one run in twenty. The canvas now leaves such a WebGL alone. In exchange, a part moved or added takes about 50 ms longer on a runner than it took there, and a frame of a drag about 30 ms; in a window of 3000 × 1700 pixels on four processors, a frame of a drag takes 0.2 s, 70 ms before. The report of the guard says how the canvas drew.
- **Opening the project** was measured anew with [the change that opens it in parts](#how-a-large-project-opens), on the desktop computer of that change: quiet, with the fixed piece of work in 176 ms, and under load, in 457 ms. The version before took 676, 716, 363 and 713 ms in the quiet run beside it. A runner of GitHub took 707 ms to 1.1 s until all was drawn then, so about 0.5 to 0.75 s now, and the budgets are at least two and a half times that.
- **An operation of a frame or two,** such as a key or the chat shown again, has a budget of more than three times, as frames come in steps of 17 ms.

How the budgets stay fair to a slow machine and keep what the fixes gained:

- **A slower machine** gets more time: the guard times a fixed piece of work first, and multiplies each budget of time by how much longer it takes than on the machine of the budgets, up to four times. The bytes of IPC and the idle CPU don't scale.
- **The budgets follow the fixes:** once a change of [the list](#what-made-it-slow) makes an operation faster, its budget comes down to three times the new time, so that the guard holds what the fix gained. The fixes #542, #548, #549, #553, #554, #559, #565, #570 and #576 made opening the project four times faster, an edit fifteen times, the ten changes of the agent three times until answered and sixteen times until shown, render_preview and the chat shown again twice. Their budgets came down from 12 s, 12 s, 3 s, 4 s, 25 s, 500 ms and 400 ms; those of opening from 3 and 3.5 s to 2 s with the change that opens a project in parts, which brought the first part and the longest task theirs. Selecting everything and the drag got their budgets with #576, an added part with #602, a traced photo with the change that reads new path data fast. The bytes of an edit, a key and the idle CPU kept their budgets, as no fix changed them.
- **It takes about 25 s** here, up to 100 s under load, and 30 to 40 s on a runner of GitHub, in a job of about a minute, longer than the step *App* of the check has left of its 15 minutes, so it is a step of its own: `performanceGuardSteps` in `test/bench/guard.mjs` runs it in an app already started too.

### In the CI

The workflow *Performance*, `.github/workflows/performance.yml`, a workflow of the project's own, runs the guard on every pull request, and by hand, in a job set up as the job *check (node)* of `ci.yml` sets up the app, since `scripts/check.sh` belongs to the blueprint. Its check *performance (M)* fails where a number goes over its budget. `--report` of the guard writes each number against its budget on the runner as Markdown: the job shows it in its summary and keeps it as the artifact `pr-report-performance`, which the PR coach shows in its comment as the part *The speed with a large project*, quiet while every number stays within its budget.

It only reports: *performance (M)* is no required check of `main`. The bots of the blueprint follow only the workflows of the project that the answer `test_workflows` of `.copier-answers.yml` names, and it names none, so the flaky-test bot would not run a failed job of the guard again, the bot for cancelled checks would not start a cancelled one again, and a failure would not move the line of the branch bot on, which would wait for its schedule, every six hours. Once an update of the blueprint names *Performance* there, and its runs stay well within their budgets, `required_checks` of `[branch]` in `.github/repository.project.toml` can name it. Until then, its failure stops no merge by itself: look at its summary before a pull request merges, and run the guard on your machine against `main` to tell a slower change from a slower runner.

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
- **Opening:** until the canvas shows the first of the project (`firstMs`), all of it (`drawnMs`), and until the panels show it too (`settledMs`), with the longest that the page was busy at once (`openTaskMs`).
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
