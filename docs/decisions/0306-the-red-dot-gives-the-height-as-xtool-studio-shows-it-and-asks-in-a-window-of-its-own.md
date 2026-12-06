# The red dot gives the height as xTool Studio shows it, and Promptline asks before the head moves in a window of its own

- Status: accepted; it changes what [0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md) measures and how [0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) asks
- Date: 2026-12-06

## Context

[0253](0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md) took the red dot's result as the thickness of the material. It counted from the honeycomb's top, which Promptline took to lie 56 mm above the dot's zero. A height below that meant that the honeycomb was out: the depth of the bed moved there, and the thickness became 0.

On 3 mm plywood the user saw 0 mm, then 1.4 mm. On the same wood, xTool Studio said 49.31 mm, after the user had rebuilt the bed's setup. So the 56 mm was no fixed height: it depends on what lies under the material. The guess about the honeycomb took a valid height for none, and moved the bed's depth. The 1.4 mm was only how far the warped wood stood above that depth. xTool Studio's log also showed that it measures the reference and the last look at a point precisely (`type: high_precision`), which Promptline did not.

xTool Studio never knows the thickness of the material. It shows the height above the dot's zero, and makes its photo straight at that height.

[0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) asks in the message box of the system before the X1 moves its head, to measure or for a detail photo, since a sheet of the page could be answered by the page itself, by a script that wants the head to move. On Windows that box looks nothing like the app; the user found it ugly and out of place beside the app's own alerts.

## Options

For what the red dot gives:

1. Keep the thickness, and let the user set the honeycomb's height.
2. Show the height as xTool Studio does, make the photo straight at it, and keep the thickness for the material only.
3. Measure the empty bed and the material, and give the difference.

For the question before the head moves:

1. Keep the message box of the system.
2. Ask in a sheet of the page, as for unsaved changes.
3. Ask in a small window of the app's own, which the main process opens over the main window and alone listens to.

## Decision

Option 2 for what the red dot gives, option 3 for the question.

- **What it gives.** The red dot gives the height above its zero, as xTool Studio shows it: 49.3 mm for the user's wood.
- **The photo.** The photo of the overview camera lies at that height, at the depth of the dot's zero less the height, as xTool Studio's thick_offset says.
- **Where it is kept.** The height belongs to the document's bed, as a step of the history ("Measure the height"). Photos taken later lie at it, until a new measurement or *Forget*, which is a step too.
- **The thickness field.** It stays the material's thickness. It names the preset and counts only where nothing is measured.
- **Precision.** The reference and the last measurement at each point ask for `high_precision`, the first look at a point does not, as in xTool Studio.
- **Several points.** *Several Points* measures up to 9 points in one go, after one question; the photo lies at their mean, and the sheet says how far they spread.
- **Marks.** The canvas marks each point with its height.
- **Re-straightening.** The overview camera's last raw photo stays in memory. A measurement after it makes it straight again, as xTool Studio does, without a second shot.
- **The window that asks.** It is modal, frameless and sandboxed, and its own preload gives the page nothing but the question, its height and the answer. It loads only `confirm.html` of the app, looks like the app's alerts, light or dark as the app is, in the accent of the system, and is as high as its question.
- **Who may answer.** The main process takes the answer only from that window's page, by its `webContents`. The main window's page can neither see the question nor answer it. Enter presses the default button, Escape cancels, and closing the window cancels.
- **Fallback.** Where the window can't open or its page can't load, the message box of the system asks, as before.

## Consequences

- The number matches xTool Studio's, so the user can compare them directly.
- Nothing depends any more on what lies under the material: the honeycomb, a board, or nothing.
- The test cross still sets the depth of the honeycomb for photos without a height.
- Option 1 for the height would ask the user for a number that xTool Studio never asks for; option 3 doubles the moves of the head.
- The question looks like the rest of the app, and still no page can skip it: the guarantee of 0231 stays. One more preload and one more page to keep; both are small, and the E2E test answers the question in that window.
- The agent's questions, from `capture_bed`, `capture_detail_photo` and `measure_height`, come in the same window.
- None of this has run on an X1 yet; the numbers come from xTool Studio's log of the user's own X1.
