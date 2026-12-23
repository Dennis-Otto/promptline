### Features

- **Sums and units in every length:** `90/2 + 5`, `9 cm` and `3/8 in` go into the fields of the inspector, the layers and the sheets as they are. What could mean two lengths, such as `90 + 5 cm`, is refused.
- **Several objects at once:** the inspector shows the fill, the stroke and the width of the stroke that they have in common, says *Mixed* where they differ, and changes them all in one step.
- **Why a value is refused** stands below its field now, not only in a tooltip.
- **A colour in three digits,** such as `#f00`, is taken.

### Bug fixes

- **Several plates keep their parts:** another machine, size or turn of the artboard moves every plate with what lies on it, in the window, in the sheet *xTool devices* and in the chat. The parts of plate 2 stayed where they were, so that they lay on plate 3 or between two plates and went to xTool Studio with the wrong job, or with none. The drafts of variants go along the same way. *Fit to content* no longer makes one artboard round all plates: it takes the largest of them.
- **A machine of your own:** the inspector of the artboard shows again, with its name, its finest detail and its lines per mm, and the button that deletes it.
- **A locked outline and its holes** stay together with *Fit to content*, which moved the holes alone.
- **A width or a height typed** for a rectangle or a picture that is flipped or turned keeps its left and its top edge, where it grew to the left or up; so does one by a formula.
- **The size of a text that you made larger by its handles** says how large it is now, and so do its capitals and its letter spacing.
- **A value typed for a locked object** says that it is locked. A place was dropped without a word, while a rectangle took a size all the same.
