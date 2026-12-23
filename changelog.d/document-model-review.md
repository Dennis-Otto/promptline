### Bug fixes

- **Holes and labels no longer jump onto a new shape.** A hole that follows a side of a panel, or a label in the middle of a plaque, stays where it is when the panel or the plaque is deleted. Before, it could jump onto the next shape you drew, and a finding of the check that you had let stand for the old shape could hide the same finding of the new one.
- **One parameter changes every number of a part.** A T-slot whose screw and nut both follow a parameter could take the new nut and keep the old screw, without a word. The numbers of a part now change together.
- **Formulas that can't work say so.** A formula for the width of a path, or one that comes to a width of 0 mm, was kept without any effect. It is now refused with the reason, also where a parameter would make such a size, and the message names the object.
- **Clean Up Paths keeps the line to cut.** With a helper line, or a line on a hidden layer, exactly under a line to cut and both selected, the line to cut could go in place of the other.
- **Jigs, puzzles and layered parts go onto a layer that you see,** never onto a hidden one, which no export and no job takes.
- **Objects that follow a side go onto any plate,** also one more than a metre away, where the move was refused before. Two objects that keep to each other stay where you put them, where they moved on at every step.
- **A picture laid onto its print** on the O1's scan is found also where its size comes from its transform.
- **PDF files with a clip in the shape of a star** drawn in one line keep all that shows in it, and the import counts a fill round a hole of its clip among the shapes that it shows whole.
- Parameters and fonts with names such as `constructor` can be undone, and the name of a plate never ends in half an emoji.
