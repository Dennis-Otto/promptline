### Features

- **The check fixes what it can.** A finding of the check for the machine now has a button where the fix takes no eye for the design: *Remove Doubles* keeps one of the shapes that lie on each other, *Close Outline* joins the lines of an outline and closes a gap of up to 0.5 mm. Undo takes either back. Every finding also says what to do about it, not only what is wrong.
- **More mistakes found before they cost a workpiece:**
  - letters of a script font that run into each other, and outlines of one object that cross, which come out in pieces;
  - an outline that one path holds twice, and shapes or pictures engraved twice on one layer;
  - with a photo of the bed, a part that lies over a hole or a burn in the sheet;
  - a material that is none for a laser, by its name, such as PVC, ABS, PTFE or polycarbonate.

### Bug fixes

- The check no longer calls an outline open that ends where it starts, or whose single lines meet all round, as a DXF often has them, and two holes near each other are one finding, not two.
- A group copied into another drawing stays a group, and a label, a pinned path or a bent text pasted there no longer goes to another object that happens to have the same id.
- A point added to a path, or taken from it, no longer moves the points of other paths that are pinned on it.
- For the C1, the check also looks at objects that name the process of their layer themselves, such as the panels of a box, and a helper line on a layer no longer keeps a tool from it. The time of a fill with the bold tip is right, and the passes of the ultrasonic chop and punch come back with a project of xTool Studio.
