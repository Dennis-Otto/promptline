### Bug fixes

- **A kiss cut stays a kiss cut.** A project of the C1 opened from xTool Studio put kiss cuts and die cuts onto one layer, and sent back to xTool Studio it cut every sticker through its backing. Each now comes onto a layer of its own with its cut, and with the tool of the C1 and its values, such as the deep-point blade or the hot foil pen. Inks of the O1 that Promptline doesn't take over, such as varnish alone, are named.
- **A template is cut as it was saved.** Put into another drawing, a sticker sheet went onto the first layer that cuts: its kiss cuts went through the backing, and heat transfer vinyl was no longer mirrored. It now goes only onto a layer that cuts it alike, else onto one of its own.
- **A template and a variant keep their alignment marks.** The marks of the copy still framed the objects of the original, so laying the cut onto the print by its marks moved other lines than the cut of the design. The depth map of a relief stays with its picture as well.
- **Scaled curves are cut round.** A text made larger by its handles, or a drawing whose file scales it, went to xTool Studio and into a DXF as a polygon with visible corners, a circle of 40 mm as few as six. Its curves are now within 0.02 mm at any size.
- **Stickers of a sheet stay in their places.** A print kept in the middle of the contour of its sticker jumped onto the next shape drawn, and one kept in the middle of a shape beside the sticker went there with every copy.
- **Very long outlines are smoothed, set onto a sticker sheet and sent to xTool Studio**, where one of some metres with fine detail, or of more than a hundred thousand points, failed with an error of the computer.
- **Pictures reach xTool Studio at their exact size.** A large picture of many pixels, such as a print of 330 mm for the O1, was up to 0.3 mm smaller or larger there than the line that cuts it out.
- **Middle lines keep the dots.** Handwriting vectorized as middle lines lost the dots of ä, ö, ü and i and every full stop. Each is now a small circle.
- **An SVG comes in at its true size.** Shapes measured in mm or %, such as a rectangle 80mm wide, came in as pixels, a quarter as large; drawings whose transform makes them very small or very large came in up to a tenth too large, or as nothing; a drawing inside another, and one of other proportions than its page, now lie where a browser shows them.
- **Every colour of an SVG is read**, by all names of CSS, with a transparency or by its hue. A line in *tomato* or *brown* came in invisible.
- **You hear when a font lacks a letter.** Inter has no *Ł*, *ř* or *→* and drew an empty box in their place, which the laser engraved, without a word. The inspector now says beside the text which letters its font lacks, and the chat hears it with its answer.
- **The single-line fonts write ’, „ and …**, which they left out: *Anna’s* came out as *Anna s*.
- **A tab or a narrow space in a text no longer draws a box**, and two lines on an arc as small as they are apart no longer make the text vanish.
- **A stretched path stays stretched.** Where a side was kept at a length, the next point moved put the path back to its old size.
- **Turning a shape keeps its size.** Each turn made it a hair smaller, a plate of 300 mm by 0.14 mm in a full round of steps of 15°.
- **A row spread along a side is even** to a thousandth of a mm. Holes along a side of 600 mm were up to 0.4 mm nearer or farther apart than the others.
- **A path that an SVG draws on after closing it keeps its shape** in xTool Studio and as a DXF.

### Performance

- **A traced SVG comes in at once.** A drawing of 2,000 shapes in one path, filled by the rule of even and odd as Inkscape and Illustrator write it, held the window up for 9 seconds, one of 5,000 for 40. It now takes less than one.
- **Middle lines of a dark picture take a moment.** *Vectorize* with middle lines took over a minute for a picture with a large dark area; it now takes about a second.
- **Projects of xTool Creative Space with large pictures open faster**, a picture of 20 MB in a tenth of a second rather than three, and a path of ten thousand points stretches at once.
