# Promptline Lite gets only what changed, and the main process starts from one file

- Status: accepted
- Date: 2026-12-16

## Context

Promptline Lite, the page of the phone, listened to a stream of events that sent each part whole as it changed, at most every 400 ms: the canvas as the SVG of the whole drawing, the chat as its newest entries. With a large drawing of 47 pictures and 10,000 paths, every change of one object sent 4 MB to the phone, which took 2 seconds to draw it; a message from the phone reached the window after the next look, and the words of the agent's answer showed only once its entry came. Each picture of the canvas came at 2048 pixels whatever it showed at: 25 MB for the drawing, about 10 seconds on Wi-Fi.

The window of the app showed 3 to 4 seconds after the start on a busy computer, of which the main process spent 1.3 to 1.9 seconds loading its own 348 modules, the MCP SDK, zod and electron-updater one by one.

## Options

### What the phone gets

1. **Each part whole, as before.** Simple, and the phone needs no state; it costs the whole drawing per change.
2. **What changed, against a version that the phone has.** The canvas carries a version; a change is a list of runs of lines of its SVG (`canvasChange`: from, how many go, the lines that come), which the phone applies to the objects it shows; the chat sends the entries from the first that changed (`patch`); the words that the agent streams come as `writing`. A phone that misses a version, or a change larger than half the drawing, gets the part whole.
3. **A diff library or JSON patches of the document.** A new dependency, or the document's model on the phone.

### When the phone hears of a change

1. **The look every 400 ms**, as before.
2. **At once**, gathered for 50 ms, by `RunningPhone.changed()` from where the window's document and chat change; the 400 ms look stays for what changes elsewhere.

### The pictures of the canvas

1. **2048 pixels each**, as before.
2. **As large as the phone shows them**, in four sizes (256, 512, 1024, 2048) by the shown size times the pixel ratio, those in view first, a larger one only as the user zooms in.
3. **WebP.** About a third of the bytes of JPEG, but Electron's main process can't encode it; a hidden page that encodes it cost 1.1 to 1.3 s of main-process time per batch.

### The main process

1. **The files of tsc**, as before.
2. **One bundle by esbuild**, with Electron, electron-updater, planegcs and pdf.js outside it, as they find files of their own; electron-updater loaded only once the app looks for an update, and for the look at the start not before 8 seconds after it, when the window has loaded: its load holds the main process most of a second.
3. **Node's compile cache** for the bundle: measured slower in Electron (750 ms against 520 ms for the import).

## Decision

Option 2 in each. No new dependency.

## Consequences

- The protocol of the phone (docs/phone.md) has `canvasChange`, `patch`, `writing`, a `version` of the canvas, `retry: 1000`, the event `beat` and the address `/api/events?canvas=<version>`; `/api/canvas-picture` takes `px`. A page of an older build reloads itself on the build that the first event names, as before.
- The phone keeps the lines of the SVG that it shows, and the objects by their ids; an object that changes is replaced alone.
- A change elsewhere in the main process that the phone must see calls `phones?.update()` (src/main/app.ts), or waits for the next look.
- `dist/main/index.js` is a bundle; the workers of the main process (work/, nest-worker.cjs) still run the files of tsc. A package that reads files beside itself goes into `OUTSIDE` in scripts/bundle.mjs.
