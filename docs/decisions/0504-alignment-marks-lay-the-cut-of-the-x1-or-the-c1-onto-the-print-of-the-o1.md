# Alignment marks lay the cut of the X1 or the C1 onto the print of the O1, as xTool Studio's multi-device mode does

- Status: accepted
- Date: 2026-12-15

## Context

The O1 prints and cuts nothing. A sticker, a printed lid or a label is printed on the O1 and then cut on the X1 or the C1. The material then lies somewhere on the cutter's bed or mat, turned a little and moved. So far Promptline had *Cut around print* ([0483](0483-print-is-cut-around-where-it-lies-on-the-x1s-photo-and-the-o1s-scan.md)): it finds the printed shapes on a photo or scan and draws new lines around them. That loses the user's own cut line, such as a contour of a certain shape, a hole or a kiss cut.

xTool Studio's multi-device mode solves this with three marks, read from its extensions DT002 (O1) and DQ003 (C1), read only:

- `THREE_POINT_BOUNDS_MARKER`: a bullseye 10 mm wide, 1 mm from the bounds of the design.
- One mark above the middle and two below the left and right edges. `breakAlignMarkSymmetry` moves the top one so that the triangle isn't symmetric.
- On the X1 (`auto-three-point`), the marks are found on the camera's photo, and the cut is laid onto the print by a rigid transform. A print thicker than 2.5 mm gets a warning.
- On the C1, the alignment is "device-defined": the C1 finds the marks itself.

The user asked for the same in Promptline: marks placed by themselves, found on the X1 first coarsely, then exactly with the close camera, only after the user lets the head move, and the original cut lines moved onto the print, live on the canvas, then opened in xTool Studio as usual. The same for the C1, by its scan. Without marks, *Cut around print* stays as it is.

## Options

1. **Keep cutting around the print.** It works without marks but loses the user's own lines.
2. **Leave it to xTool Studio.** Studio's multi-device mode works only on projects made in Studio. A project from Promptline would have to be laid out there again.
3. **Marks like Studio's, found by Promptline on the X1's photos and the C1's scan.** The user's own lines are kept. Promptline does the whole flow on its own documents.

## Decision

Option 3.

- **The marks.** Studio's geometry: bullseyes of 10 mm, a dot of 2 mm radius and a ring between 3.5 and 5 mm, black on a white disc, 1 mm from the bounds.
  - **The bounds** are those of the print and its cut lines together, so a contour wider than the print stays inside.
  - **The asymmetry.** The top mark moves left in steps of 1 mm, rather than Studio's 5 mm, until no two sides of the triangle differ by less than twice the search's tolerance (3 mm plus 1.5 % of the longest side). Then neither a turned nor a mirrored print matches the drawing. For designs under about 50 mm, no shift gets there; the most lopsided triangle is kept, and the check of the fit still refuses a print that doesn't lie as drawn.
  - **Where they go.** A layer *Alignment marks*, or *Ausrichtmarken* in German, that prints, in a group whose `marks` lists the objects it frames.
  - **When.** *Open in xTool Studio*, the O1's step on the bar of the steps ([decision 0503](0503-a-project-on-several-devices-goes-step-by-step.md)), `open_step_in_xtool` and *Save xTool Files* place them on a plate of the O1, large or small board, that has something printed and lines cut after it. They place them again where the design moved, as one step that undo takes back. A plate where a mark would leave the board gets none, and the chat of the window says how far to move the design. A copy of the marks is a plain group.
- **The jobs.**
  - The O1's job prints the marks with the design. It leaves the cut lines out, as always.
  - The X1's and the C1's jobs leave the marks and the framed print out, and cut only the lines.
- **Finding them.**
  - **The search.** A search for dark rings with a light disc around them, on the whole photo, matched to the triangle of the design within 3 mm plus 1.5 %. It is in `src/shared/camera/marks.ts`, Promptline's own, as Studio's is native code.
  - **On the X1.** The overview photo first. Then, after a window of Promptline asks, the head stops over each mark, the close camera's light on. Each mark's centre is fitted from its ring and dot on a close photo made straight around it at 16 px/mm. A mark whose close photo is unclear, with a spread over 0.15 mm, keeps its place from the overview photo.
  - **On the C1.** Its last scan, or the scan under the drawing, which lies in mm on the mat already. Promptline finds the marks itself, rather than "device-defined", since it reads the scan and the C1's own alignment isn't reachable.
- **The fit.** A rigid transform by least squares, as Studio's. It is refused, and nothing moves, where:
  - a mark is missing;
  - the marks of more than one design match;
  - the scale is off by more than 1 % plus the error of a mark over the triangle's size, which a wrong print, thickness or material does;
  - a mark lies off the fit by more than 0.5 mm on close photos or the scan, or 1.5 mm on the overview photo.
- **The move.** The marks and every object they frame, locked ones too, are turned and moved as one step. The formulas that would put a moved object back are dropped.
- **With the steps.** On a plate of the O1, the device that finds the marks is the one that cuts its print, the X1 unless the steps name the C1. The step of that device moves its cut by the offset kept for the pair. So the design moves onto the print less that offset, and the step's job lands on the print. The answer says the offset, as the canvas then shows the design that far off the photo. The kept offset isn't used as a first guess, since the search looks at the whole photo anyway.
- **Live.** The canvas shows each stage, the photo, the search and each close photo, with the marks found ringed.
- **The window and the chat.** *Align to marks* in the sheet of the X1 and of the C1, and on the cut's step of the bar of the steps, while the drawing has marks. *Add › Alignment Marks* and *Remove Alignment Marks* in the menus. For the chat, `add_alignment_marks` and `align_to_marks`, one tool for both devices, never inside `run_tools`.
- **Left to others.** The thickness limits of a print from the O1 cut on the C1 go to bundle R. Studio's warning above 2.5 mm isn't repeated: the scale check refuses a photo made at the wrong height.

## Consequences

- The user's own cut lines reach the print. *Cut around print* stays for prints without marks.
- Tested on synthetic photos only, as no O1 print has been on an X1 or a C1 yet. On them:
  - each mark lay within 0.05 mm on the close photos and the scan, and within 0.1 mm on the overview photo at 4 px/mm;
  - the moved lines lay within 0.1 mm of the print with close photos or the scan, and within 0.3 mm with the overview photo alone.
- `PROMPTLINE_MARKS_STAND_IN` names synthetic photos that stand in for the X1's cameras and the C1's scan. The end-to-end test walks the whole flow on them, from the window and from the chat, and never reaches a device.
- The first run on a real O1 print decides:
  - how dark the O1's black prints on the material;
  - whether the close camera's height holds for a print on thin card;
  - whether the C1's scan shows the marks clearly enough.
