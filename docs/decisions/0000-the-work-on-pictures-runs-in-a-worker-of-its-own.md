# The work on pictures runs in a worker of its own

- Status: accepted
- Date: 2026-12-16

## Context

The steps that change the pixels of a picture ran on the page's thread: bringing a picture to 500 PPI (decoding, the tiles of the model, stitching, encoding), `upscale_picture`, engraving, cropping, clearing the background, cutting a picture to a part, bleeding it beyond a sticker's cut, tracing, vectorizing, a layered picture, a depth map and the outline of a picture's contour. Only the dithering, the model's tiles, the depth estimate and Lanczos had workers of their own; CanvasKit read and wrote every picture on the page. While any of them ran, the canvas stood still and the chat took no keys: with 40 large pictures in the drawing, making a photo of 3000 × 2000 larger by Lanczos stood the window still for 17 to 18 s, a depth map for 6 s, the background of a picture for 3.6 s, cropping an engraved picture for 4.6 s, and a key pressed meanwhile waited as long.

## Options

1. **Yield on the page**: cut each function into slices with a pause between them. CanvasKit's decoding and encoding of one large picture is one call of seconds that can't be cut, and every function would need its own slices.
2. **A worker per function**, as the dithering has. Each would load CanvasKit for itself, and a step that reads, cuts and engraves a picture would send it from worker to worker.
3. **One worker for the work on pictures** with CanvasKit and ONNX Runtime of its own, which runs the very functions that the page ran, on the same CanvasKit.

## Decision

Option 3 (`src/renderer/picture-work.ts`, the worker `src/renderer/pictures/index.ts`, bundled as `dist/renderer/picture-worker.js`):

- **The same functions.** The worker runs the functions of `canvas/engrave.ts` and of `shared/document` with its own CanvasKit, which is the same WebAssembly as the page's and draws on the CPU there as on the page, so a picture comes out byte for byte as before. The page sends the picture and gets back the data URL or the path data that it made itself before; it makes the step from them as before.
- **500 PPI and the model entirely in the worker.** Decoding by the browser (`createImageBitmap`), the model tile by tile in ONNX Runtime, the stitching, Lanczos and the encoding all run there; what the model made four times larger moves to the worker with the next size and back, not copied. The bar above the canvas hears how far the model came, as before.
- **Two of them.** One for the model and 500 PPI, which can take minutes, and one for all the rest, so that cropping or engraving doesn't wait behind the model. Each starts at its first piece of work and ends a minute after its last, which gives its memory back. The one for the rest starts already where a picture is selected or a message goes to the agent while the drawing holds a picture, so that CanvasKit is compiled when the work comes (the first piece in a cold worker took 1 to 4 s longer).
- **The model on several tiles at once.** ONNX Runtime runs on one thread in a page without cross-origin isolation, and Real-ESRGAN realesr-general-x4v3 takes about 8 s per tile there, so a picture of 1024 × 1024 took minutes. The worker of the model starts workers of tiles of its own (`src/renderer/tile-pool.ts`, `src/renderer/tiles/index.ts`, `dist/renderer/tile-worker.js`), half the cores less one, at least one and at most three, each with its own copy of the model, and gives each tile to one that is free. Each tile writes only its own part of the larger picture, so the order in which they come back changes nothing, and the picture is byte for byte that of one worker; a tile that fails makes the picture by Lanczos as before, and no further tile starts.
- **A depth map in two pieces** around the worker of depth maps: the picture read at the model's size in the picture worker, the estimate in the depth worker as before, the map made and engraved in the picture worker.
- **The page does it where no worker can.** Where a worker doesn't start or fails, the page does what waits and what follows itself, as before, without the model; after two failures it stops starting workers.
- **A step waits for its picture.** The inspector's buttons, the sheets and the chat's geometry requests take the step once the worker answers, where the picture is still as it was; a picture changed meanwhile takes no step from an old answer.

## Consequences

Measured in the built app with a drawing of 40 JPEGs of 3000 to 5000 pixels (172.6 MB of data URLs), keys typed into the chat throughout, on a machine that other work kept busy; see the pull request for the table. The window's longest stand-still during each piece of work falls from seconds to about a third of a second, which is the main process sending the window the whole drawing for each request; keys typed meanwhile show within 35 to 45 ms in 95 % of cases instead of waiting seconds. The pictures, engravings, traces and depth maps of 21 cases are the same, field for field, as before.

The model on three workers of tiles (6 cores, 12 threads) made a picture of 640 × 480 four times larger with a model of the shape of realesr-general-x4v3 in 34 to 40 s instead of 84 s, byte for byte the same picture.

What stays on the page: the comparison of raster methods dithers in the worker of the dithering as before (its picture is read in the picture worker now), the sticker sheet waits for the bleed of its pictures, and drawing the results is the canvas's. A function that works on pixels goes into `pictureWorkDone`, not into the page.
