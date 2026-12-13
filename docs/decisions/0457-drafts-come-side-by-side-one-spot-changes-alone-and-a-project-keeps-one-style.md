# Drafts come side by side, one spot changes alone, a project keeps one style, and a picture is cut to its part

- Status: accepted
- Date: 2026-12-14

## Context

The user makes most pictures with ChatGPT through Codex and called that very important. They asked for eight things: drafts that come one by one instead of all at the end, a way to cancel, a format that fits the part, a clear background, sharpness for the size, styles for the laser, a change of one spot only, and one style across a project.

Before, one run of Codex made all drafts of a request one after another, and the chat showed them only once the last was done. A request for four drafts took about four times as long as one before anything showed.

The same pull request carries a second request, first made in #441. The user asked the chat for a realistic texture of a plane, made from a render of its part, cut exactly to the part and engraved on the X1. The agent on Codex gave up with three workarounds:

- Its own renders could not start a new picture. Only pictures that the user sent were files of the chat, and `render_preview` answered with a picture but no file.
- A picture could only be cut to a rectangle, with `crop_picture`.
- Laid on by hand, the picture covered the parts beside its part.

The user asked for the missing functions instead of the workarounds. The rules that matter were to go into the tools as refusals, not only into their descriptions.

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

For pictures of the agent:

1. **Let `from` take any file.** The agent could give paths outside the chat, such as the user's own files.
2. **Keep each picture of a tool as a file of the chat.** It joins the list of files that `from`, `show_pictures`, `add_picture` and `put_picture_on_part` take, as the stills of `show_3d` already did.

For the picture that a part starts from:

1. **The render that the agent chose.** Its framing is the agent's, so the new picture could not be laid back onto the part.
2. **A render of Promptline's own,** framed by a rule: the part and what lies on it, a margin of 4 % of its longer side and at least 2 mm, in the shape of picture that the picture model makes and that wastes the least (square, 3:2 or 2:3). The frame goes with each new picture, which then lies exactly where the part was in it.

For the cut, by what xTool Studio does with a picture. Its code shows the following:

- A `BITMAP` that it passes through as it is, as Promptline's engraving in dots, is blended onto white. A clear pixel becomes white, and the laser burns nothing there.
- Its own grey and Jarvis dots go to a native module, whose handling of alpha can't be seen.
- A `BITMAP` takes a `mask`, a vector that it applies by source-in, but nothing documents it.
- The O1's `BITMAP_PRINT` prints no ink where a picture is clear.

So the choices were:

1. **A mask of xTool Studio.** It is undocumented, and the window and the phone would need a clip path of their own.
2. **The cut baked into the picture's alpha,** clear outside the outline and in its holes, as Remove Background already makes it. The window, the phone and the files for xTool Studio all show it without more, and Promptline's engraving keeps it, since what it doesn't burn is clear.

## Decision

Option 2 each time. The drafts run side by side, each a run of its own; a spot changes alone and the rest is laid back exactly; the first picture chosen is the style of the project; Real-ESRGAN makes a coarse picture sharp, Lanczos where it can't.

The format, the clear background and the styles are words of the prompt for Codex, and parameters for the API where it has them (`size`, `background`). A picture asked for without a background that comes on a plain one all the same is cleared by Promptline from its edges. A safety rejection of the picture model stays a rejection: no style, format or reference rewrites a prompt to get past it.

For the picture of a part, option 2 each time too: pictures of tools are kept as files of the chat, a part starts a picture by a framed render of Promptline's own, and the cut is baked into the alpha.

- `put_picture_on_part` lays a picture onto a part, or any closed shape, and cuts it to the outline in one step. By default Promptline engraves the cut picture in dots, which xTool Studio passes through as they are, so the laser burns nothing outside the outline; `engrave` false leaves it for a print of the O1. The picture keeps the id of the part that it was cut to.
- The rules are refusals:
  - `add_picture` refuses a picture drawn for a part, which belongs on it with `put_picture_on_part`;
  - `replace_picture` refuses a picture cut to a part;
  - `generate_pictures` refuses a second part, and a `place` with a part.
- The motifs of others and the picture model's own filter stay as they were. A render of a part is only a picture to start from: nothing is changed to get past a refusal.

## Consequences

- The first draft shows after the time of one picture:
  - With the stand-in of Codex in the end-to-end test, whose drafts take 0.2, 2.5 and 5 seconds, the first showed after 0.3 to 0.7 seconds and all three after 5.2 to 5.5, where one run for all would have shown them only after 7.7.
  - One real request of two drafts on the plan of the user, through Codex, brought both after 33.5 seconds, side by side.
- Four runs at once use the plan of the user four times at once. Where its limits refuse one, that draft fails and the others come.
- A cancel stops the runs and the requests at once; what came stays.
- The project file holds a small picture more, at most 512 pixels on its longer side.
- The model of Real-ESRGAN made a picture of 96 × 64 pixels four times as large in 1.8 seconds, and takes about four minutes for one of 1024 × 1024 pixels on the CPU of the window; the bar above the canvas shows its tiles.
- The agent needs no workaround for a texture on a part: `generate_pictures` from the part, the user's choice, `put_picture_on_part`, and the plate goes to xTool Studio as usual.
- A cut picture loses what lies outside the part. Undo brings it back.
- xTool Studio's own dots of a clear picture remain untested on the X1. Promptline engraves the picture itself unless told otherwise, so the files take the path that its code shows to be safe.
