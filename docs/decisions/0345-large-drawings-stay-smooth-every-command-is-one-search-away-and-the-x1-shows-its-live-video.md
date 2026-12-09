# Large drawings stay smooth, every command is one search away, and the X1 shows its live video

- Status: accepted
- Date: 2026-12-09

## Context

After release 1.5, the user asked where performance, UI and UX could still improve. Measured in the built app with 3000 small paths, as a traced picture has:

| What | Measured |
| --- | --- |
| Zoom and pan | frames of 240 to 830 ms |
| Ctrl+A | 0.5 to 0.8 s |
| Nudging everything | 2.5 to 3.4 s |
| Undo of an add | 1.6 s, growing with the square of the step |
| Coming back to a large tab | 2.1 s |

The user also found three problems:

- The crosshair was white and couldn't be seen on the white paper of a sketch.
- The device sheet still had its own material list, which repeated the thickness.
- The inspector showed up to 20 buttons at once.

While this was being built, they asked for the X1's live video in Promptline too, as their own Home Assistant integration (ha-xtool) shows it.

These are the decisions of release 1.6 that change how Promptline works, not only what it can do.

## Options

How the canvas stays smooth:

1. Draw everything each frame, faster.
2. Keep a picture of the last drawing, show it scaled while the view moves, reuse it while only the selection changes, and draw only what moves during a drag.

How a step is applied and undone:

1. Copy the whole document for each operation, as before.
2. Copy only what a step changes, and send the window only what changed.

How the user finds a command:

1. More buttons and menus.
2. One list of every command, which the menus, the + and a search on Ctrl+K share, with only the most used buttons in sight.

How the live video reaches the window:

1. Through Home Assistant's go2rtc.
2. Straight from the X1, decoded in the window with WebCodecs.

## Decision

Option 2 in each case.

### The canvas

- **A kept picture.** After a drawing that took more than 8 ms, the canvas keeps a picture of it without the selection and guides (`src/renderer/canvas/scene.ts`).
  - While the view zooms or pans, the canvas shows that picture scaled, and draws sharp 120 ms after the view rests.
  - While only what lies over it changes, such as the selection, it shows the picture 1:1.
  - The picture is reused only when every input of the drawing is the same. The list `shows` names them, and a new input must join it.
- **During a drag,** only the moved objects are drawn over a picture of the rest. They show above the others until the drag ends.
- **The inspector and the panels** update at most every 100 ms during a gesture when they are slow.
- **A nudge shows at once,** before the main process has recorded it.

### Steps

- **Copy on write.** `applyAll` works on a draft that copies each container once, the first time it changes. A step costs what it changes, not what the drawing holds.
- **Patches.** Main sends each window numbered patches against the last document of the same tab, with the whole document as fallback. Unchanged objects keep their identity, so the window's caches survive.
- **Tab pictures.** A tab with 500 or more objects shows a picture of its last drawing at once when it comes back. The real drawing follows.
- **Lazy loading.** Rarely used sheets, the font reader and the solver load on first use from chunks of the renderer bundle.

### Finding commands

- **One registry** (`src/renderer/commands.ts`) gives every command a name in both languages, a task, a shortcut and other words that find it. The context menu, the + menu and the search take their entries from it, and a test fails where a menu command is missing.
- **The search** on Ctrl+K offers only what applies to the selection now, with the last used first. It runs a command the way its menu entry or button would, and offers the chat last.
- **The inspector** shows at most five buttons per kind of object, and the rest under "Mehr …", grouped by task.
- **The + menu** shows six groups and a search field.

### Materials

- **One picker** (`src/renderer/material-picker.ts`) serves the layers panel, the device sheet and every sheet that chooses a material. The user's own materials come first, and "Materialien bearbeiten …" comes last.
- **The thickness of the device sheet follows the drawing's material.** It is derived, not stored, so the two never disagree, and one undo takes both back.
- **A material becomes the drawing's** even where no layer takes its values. The window and the chat's `set_material` agree on this.

### Pointer and keys

- **Pointers of Promptline's own,** dark with a white halo, replace the system crosshair. The pad of a sketch shows the pen's colour and width.
- **The text tool keeps what was typed** on Escape and on a click elsewhere, as xTool Studio does. A new text and its words are one undo step.
- **Space and a drag pan** with any tool.

### The bed photo

- **Every piece** on the bed is found, and the frame never is.
- **Holders** such as clamps are found as what is neither material nor bed. One click keeps them free with the existing areas kept free.

### The X1's live video

- **The connection.** Promptline opens the X1's media socket on its own session and sends the heartbeat there too. It puts the SPS and PPS in front of every key frame, and starts a new video only after the last has stopped. These follow pull requests 95 to 97 of ha-xtool.
- **The picture.** A worker decodes the H.264 with WebCodecs and draws it, straightened by the photo's calibration, on a canvas of its own under the drawing. A video frame never redraws the drawing.
- **One camera at a time,** shared by the canvas and the device sheet. The other camera shows as a still.
- **No fight over the video.** Promptline never takes it back from another client, such as Home Assistant or xTool Studio, by itself. It says where the video is and offers to try again.
- **The video runs only while someone watches.** It pauses for photos and measurements.

## Consequences

- **Speed,** with 3000 paths:
  - Zoom and pan keep frames of 17 to 26 ms.
  - Ctrl+A takes about 0.2 s.
  - A nudge takes about 0.2 s.
  - Undoing an add takes about 20 ms.
  - Coming back to a large tab shows its drawing at once.
- **Softness.** While the view moves, the drawing is soft for up to 120 ms. While a selection is dragged, it shows above the objects it passes.
- **Memory** stayed about the same. The kept pictures and documents cost what the panel trees no longer cost.
- **Lazy sheets.** A sheet that loads lazily takes up to 0.2 s the first time. A new rare sheet must be added to `rare-sheets.ts`.
- **The menu bar** of the main process keeps its own template, because the main process can't import the window's registry.
- **The live video is untried on a real X1.** It assumes that the video shows the same field as the photo, and its handling of other clients follows ha-xtool rather than tests on the laser.
- **Clamps** of the material's own colour aren't found.
