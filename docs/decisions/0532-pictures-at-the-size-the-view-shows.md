# The canvas decodes each picture at the size that it shows it

- Status: accepted
- Date: 2026-12-15

## Context

A drawing of an O1 project held 43 pictures at 500 PPI, 62 MB of data URLs. With it, the window of v1.34.0 used about 1.8 cores all the time and 2.5 to 2.9 GB of memory, the chat lagged, a step of the agent took 17 to 111 s, `render_preview` 23 to 26 s and then "the window is busy". In the end the window said "Promptline couldn't start its canvas: memory access out of bounds", and every tool that needs the window failed.

A synthetic drawing of the same kind, 40 JPEGs of 2000 to 4000 pixels on three plates and 30 shapes, 82.5 MB, measured in the built app and profiled with the CPU profiler of the page:

| | before |
| --- | --- |
| open the project | 25.6 s |
| CanvasKit's memory (WebAssembly heap) | 1191 MB after opening, 1315 MB after a preview |
| the page's process | 1.3 to 1.9 GB; the GPU process up to 2.8 GB |
| `run_tools` with 4 changes | answered after 1.8 s, then the window drew for more than a minute; a key pressed meanwhile waited 76 s |
| `render_preview` | 17.3 s, and 17.4 s again |

The profiles showed why:

- **Every drawing decoded every picture again.** The canvas kept decoded pictures up to 768 MB, whole, with mipmaps. Forty pictures took about 1.9 GB, so the cache let go of each picture before it came round again: a drawing decoded all forty, on the page's thread. In `render_preview` 16.3 of 17.3 s went to `decodedHere`: 7.3 s turning base64 into bytes one character at a time, 6.8 s in CanvasKit's JPEG decoder, 2 s in mipmaps. Each step of the chat drew the canvas again, 15.5 of 21 s of each in the same decoding.
- **CanvasKit's memory grows to its end.** Its WebAssembly heap can grow to 2 GB. The pictures and their copies took it past 1.3 GB in the synthetic drawing; a malloc that fails there gives CanvasKit address 0, which corrupts its memory and traps later with "memory access out of bounds". The page took every error as a failure to start and left the canvas dead.
- **Each step checked the megabytes of every picture again.** `checkObject` ran a regular expression over each data URL up to three times on every update of an object, also for a step that only moved it; the plates summary applied such steps to every object, 1.6 s for each drawing.
- **The 500 PPI keeper.** Its window decoded the picture as it came with CanvasKit on the page, and the window got the whole document, all pictures in it, for each picture. The model ran on varnish and white passes, whose masks need no detail made up.

## Options

1. **A larger cache.** It would hold 1.9 GB of pixels, within the 2 GB of CanvasKit: the next picture traps.
2. **The pictures at the size that the canvas shows them.** The canvas shows a picture of 5906 pixels across a few hundred pixels. A level of a picture is its pixels halved as often as it still shows no larger than them, at least 256 pixels; a worker decodes the picture at that size, `createImageBitmap` with `resizeQuality: "high"`, off the page.
3. **Tiles of each picture**, as a map does. More than the canvas needs: it shows whole pictures, seldom one at its full pixels.

## Decision

Option 2 (`src/renderer/canvas/picture-cache.ts`, `draw.ts`):

- **Levels.** The canvas asks the worker for the level that each picture shows at; while it comes, it shows a finer level that it keeps, else the nearest, else what the object showed before, else its box faintly. Pictures beyond what the canvas shows are not decoded. The canvas draws once for the pictures that come together.
- **A budget, and nothing thrashes.** The levels take at most 192 MB. Beyond that, the levels that the last drawing didn't show go, those shown longest ago first; a level that the drawing now shows never goes, so that no drawing pushes out what it needs itself and decodes it again and again.
- **Exports are unchanged.** An export, `export_file`, the picture of a project and the look of a project still draw every picture whole at 500 PPI, decoded on the page and freed once drawn, so that forty of them never sit in CanvasKit's memory together.
- **Previews for the chat** (`render_preview`, the picture of a template and of a part) say `shrunk`: the worker decodes the levels that they need first, and the drawing decodes nothing on the page.
- **Base64 natively.** `Uint8Array.fromBase64` and `toBase64` (`src/shared/base64.ts`), where the page turned it into bytes one character at a time.
- **A step checks only what it changed.** `checkObject` takes the object as it was, and doesn't read its data URLs again where the step left them as they were.
- **CanvasKit starts again where it trapped** (`src/renderer/canvas/kit-life.ts`). The page draws through a stand-in of CanvasKit. A trap of its WebAssembly makes a new CanvasKit, which the stand-in takes; the surfaces, the kept drawings and the pictures forget what the old one held without freeing it, the canvas draws again, and a note says once that it started again. After five times, it says that it failed, as before. Where the new CanvasKit can't draw with the context of WebGL that the old one held, it draws in software on a layer above, as after a loss of WebGL; and where it doesn't start within 20 s, the window says so rather than standing still.
- **A page that broke down loads again** (`src/main/page-again.ts`). On the Linux of the CI, a trap of WebAssembly out of bounds didn't reach the page as an error: its process stood still for minutes and then crashed, so the window stayed white, and closing the chat waited without end. The drawing, the chat and the tabs live in the main process, so that main loads a page that crashed or ran out of memory again, at most three times in ten minutes. The e2e step there traps with "unreachable", as CanvasKit does where it aborts; on Windows and macOS with "memory access out of bounds", as for the user.
- **The 500 PPI keeper** sends the window the picture alone; the window decodes it in the worker, not in CanvasKit; and the model makes no picture sharp whose print passes print no colour, only white, varnish or a relief.

## Consequences

The same synthetic drawing after the change:

| | before | after |
| --- | --- | --- |
| open the project | 25.6 s | 2 to 10 s, all pictures shown 4 s later |
| CanvasKit's memory | 1191 to 1321 MB | 128 to 218 MB, of it 11 to 43 MB pictures |
| the page's process | 1.3 to 1.9 GB | 250 to 560 MB; the GPU process 75 to 130 MB |
| at rest | 0.05 cores; with the pictures of the e2e step busy 101 % of the time, decoding without end | below 0.02 cores, busy 0 % |
| `run_tools` with 4 changes | 0.3 to 1.8 s, then 33 s to more than a minute of drawing | 0.16 to 0.25 s, drawn within 6 ms |
| a key pressed meanwhile | 76 s | 60 to 130 ms |
| `render_preview` | 17.3 to 20 s | 0.13 to 1.5 s |

An e2e step (`test/e2e-many-pictures.mjs`) places forty pictures of 9 and 25 million pixels and checks generous limits for the time until all show, CanvasKit's memory, the page at rest, four changes of the chat, a preview, and that a real trap of WebAssembly starts the canvas again. Before the change, the same step on v1.34.0 failed each of them.

A picture drawn larger than it is still comes whole; a level of a picture that the canvas zooms into comes a moment later, while the coarser one shows.
