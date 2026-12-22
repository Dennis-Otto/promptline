# A large project opens in parts

- Status: accepted
- Date: 2026-12-22

## Context

A project of 10,000 paths, 45 pictures and a chat of 2,000 entries showed nothing for 8 to 11 seconds on a laptop, and the window stood still for most of them. A profile of the opening, with every process of Promptline held at a quarter of its speed, named the shares:

- **A quarter in the thread that reads the file.** Most of that was work done twice or in the slowest way: `JSON.parse` called a function for each number of each path, a regular expression read the pictures of the chat that the thread had just written itself, and fflate unpacked the JSON in JavaScript.
- **A fifteenth in the main process, on the way to the window.** The drawing was copied object by object from the thread to the main process, to the page and once more over the bridge into the page, and the pictures of the chat as often as the chat showed them.
- **Two thirds in one task of the page.** It read the path data of every path, drew all of them, and worked out the box, the length and the plate of every object for the bar of the plates and the button of the devices, before it showed anything. A path with an arc, such as every part with rounded corners, went to CanvasKit's own reader, three times slower than Promptline's.

## Options

1. **A picture of the drawing in the project file, shown first.** It would show at once, but it is a picture: nothing on it can be clicked, it differs from the drawing in another window or another theme, and a file from another version has none.
2. **The document in parts**, the plate shown first and the others after it. The window would hold a drawing that isn't whole, and everything that reads it, such as Select All, an export, the check or a step of the agent, would have to wait for the rest or be wrong.
3. **The document whole, its picture in parts.** The window has all of the drawing from the start; only what it works out from it comes bit by bit.

## Decision

Option 3 (`src/renderer/opening.ts`, `src/renderer/canvas/parts.ts`):

- **The canvas draws in parts**, each about as long as a frame or two may take, over the picture of the parts before, in the very order of a drawing at once. Between two parts the page answers. A zoom or a step on the way begins the drawing anew for the new view or the new document, and what showed stays until as much shows again, so that nothing goes away once it was there.
- **The panels come last, once.** The bar of the plates, the button and the steps of the devices, the check and the inspector show the drawing when all of it is known, rather than filling up bit by bit, which would move what lies beside them. What the user selects meanwhile shows in the inspector at once.
- **The thread that read the file works ahead.** It gives the boxes of the objects first, which tell a click what may lie under it, then their lengths and the time of each plate. The window and the main process take them instead of reading each path again.
- **The rest comes in the background.** What Select All and a move of everything ask of each path, which the opening read on the way before, is worked out once the panels show, 8 ms at a time with room for a frame between.
- **Whoever asks earlier works it out.** Nothing waits for the opening to end: Select All, an export, the check of the agent or an edit reads the document, which is whole, and computes what isn't known yet, as before.
- **The document travels as text.** The thread hands over the JSON of the document and the data URL of each picture once; the main process and the page each make their own objects of it.
- **The view is right from the first part.** A project of several plates was drawn in the view of the drawing before it, then once more after a glide to its own.
- **A small project is drawn at once**, with its panels, as before: all of it is one part.

## Consequences

On a desktop computer, the first of a project of size L shows after 0.6 instead of 2.3 seconds and all of it after 1.2, one of size XL after 1.1 instead of 5.3 and 2.3; [Performance](../performance.md#how-a-large-project-opens) has all numbers. The longest that the page is busy at once fell from 1.5 to 0.2 seconds, and from 3.6 to 0.3. Promptline takes a tenth less memory at both sizes, as copies on the way are gone.

- What a panel shows of every object belongs into what follows the drawing (`beginOpening` in `src/renderer/index.ts`), in steps of an object each, and what the thread can work out into `workedAhead` (`src/shared/document/plates.ts`).
- A few pixels in ten thousand, at the edge of lines that cross between two parts, differ by a shade from a drawing at once, as the graphics card smooths each part by itself. The next drawing of the whole draws them as before.
- Promptline's own reader of path data works out the curves of arcs as CanvasKit does, to the last bit (`src/renderer/canvas/path-arcs.ts`), which a test compares on thousands of arcs. A new version of CanvasKit that works them out otherwise fails that test.
- A project that comes back after a crash still draws at once.
