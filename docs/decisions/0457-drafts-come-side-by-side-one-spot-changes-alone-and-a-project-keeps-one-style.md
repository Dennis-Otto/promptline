# Drafts come side by side, one spot changes alone, and a project keeps one style

- Status: accepted
- Date: 2026-12-14

## Context

The user makes most pictures with ChatGPT through Codex and called that very important. They asked for eight things: drafts that come one by one instead of all at the end, a way to cancel, a format that fits the part, a clear background, sharpness for the size, styles for the laser, a change of one spot only, and one style across a project.

Before, one run of Codex made all drafts of a request one after another, and the chat showed them only once the last was done. A request for four drafts took about four times as long as one before anything showed.

## Options

For the drafts:

1. **One run of Codex for all, as before.** Simple, but the first draft waits for the last.
2. **One run for each draft, at most four at once,** each asked for one picture and told which draft it is, so that the drafts differ. Each draft shows as soon as its run ends, and a run that fails leaves the others.

For a change of one spot:

1. **Ask for the whole picture again with the change.** The rest of the picture changes too, often a lot.
2. **Mark the spot and lay only it into the old picture.** The API takes the spot as its mask. Codex has no mask, so it gets the picture with the spot marked, and Promptline cuts its answer to the spot with a soft edge of a few pixels. Outside the spot, the picture stays exactly as it was, whatever the model did there.

For the style of a project:

1. **The prompt of the first picture, repeated.** Words keep the subject, not the look.
2. **The first picture chosen, kept small in the project file** and sent along as a reference of its style, which the user turns off, removes or replaces.

For a picture too coarse for its size:

1. **Lanczos only.** Always there, but it makes up no detail.
2. **Real-ESRGAN (realesr-general-x4v3, BSD-3-Clause, 2.5 MB),** downloaded once and run in a worker of the window, tile by tile, with Lanczos where it can't download.

## Decision

Option 2 each time. The drafts run side by side, each a run of its own; a spot changes alone and the rest is laid back exactly; the first picture chosen is the style of the project; Real-ESRGAN makes a coarse picture sharp, Lanczos where it can't.

The format, the clear background and the styles are words of the prompt for Codex, and parameters for the API where it has them (`size`, `background`). A picture asked for without a background that comes on a plain one all the same is cleared by Promptline from its edges. A safety rejection of the picture model stays a rejection: no style, format or reference rewrites a prompt to get past it.

## Consequences

- The first draft shows after the time of one picture. With the stand-in of Codex in the end-to-end test, whose drafts take 0.2, 2.5 and 5 seconds, the first showed after 0.4 to 0.7 seconds and all three after 5.3 to 5.5, where one run for all would have shown them only after 7.7.
- Four runs at once use the plan of the user four times at once. Where its limits refuse one, that draft fails and the others come.
- A cancel stops the runs and the requests at once; what came stays.
- The project file holds a small picture more, at most 512 pixels on its longer side.
- The model of Real-ESRGAN takes about four minutes for a picture of 1024 × 1024 pixels on the CPU of the window; the bar above the canvas shows its tiles.
