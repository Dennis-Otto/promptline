### Bug fixes

- *Print onto cut parts* lays the print of a tag, a ring or a plate with screw holes as the part was cut. Before, a part that looks the same turned round took its print turned at random or, where Promptline took it for turned over, none at all. *Place on blanks* no longer turns a design on such blanks either.
- Parts larger than some 7 cm that touch each other on the O1's board are told apart again, instead of ending with "Maximum call stack size exceeded".
- A sheet nearly as large as the board of the O1 is found exactly again where the board has print beside it. Before, its outline could reach up to that print and came out as one uneven curve.
- A blank on the O1's board of which only a hole shows is no longer taken for a blank as small as that hole.
- *Change only this* on a picture without a background no longer leaves a dark fringe around the new part.
- The process *Raster* and the *Distance* from a point were named in German in the English app, and in English in the German one. The German app names the artboard *Arbeitsfläche* and the canvas around it *Zeichenfläche* everywhere, and texts on the X1, on *Remove Background* and on the picture models are right again.
- On a Mac, ⌘ with the wheel zooms the canvas, as the sheet of the shortcuts says.
- A sketch with more than 60 texts and dimensions no longer keeps its message from being sent; the picture still shows them all.
- *Weiches Leder* is taken for leather, not for oak, when a picture is made in a style.
- An assembly guide in German writes the sizes of small parts with a comma.

### Performance

- *Print onto cut parts* tells the parts on the board by their outline some 6 times faster, and copies of one part a hundred times faster, so that the window no longer stands still for seconds. An offcut on the board no longer costs seconds and gigabytes where many parts of the design are missing.
- Promptline finds the material on a photo of the X1's bed four times faster where much is printed on it, and *Cut around print* on it takes a third of the time. The assistant's search for the material on the photo under the drawing no longer holds the window up.
- The search for blanks on a scan of the O1's board takes a third of the time where many of them lie on it.
- Pictures in PNG open in about half the time, such as for a change of one spot or a clear background.
