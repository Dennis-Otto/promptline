### Performance

- *Smooth Paths* takes a tenth of the time, and works off the window for many or long paths, which says above the canvas that it does. A thousand small shapes of a traced picture stopped the window for 14 seconds.
- Pasting, grouping and pointing the chat to thousands of objects no longer stops the window. Shapes pasted from another program came in 11 seconds for 4,000 and come in a tenth of a second, a group of 4,000 took 3 seconds, and *Add to Chat as Reference* on a group of 2,000 took 5 seconds.
- The Tab key goes from object to object at once in a drawing of 10,000 objects, where each press took over 2 seconds.
- *Save the Material Preview* draws its picture off the window, which stood still for a second or two.
- The history of a drawing of thousands of steps shows the 200 around the current one, and the others with a click, as each step wrote all of them anew.

### Bug fixes

- A picture copied in another program pastes also after something was copied in Promptline, which came in its place. And a copy that is too large for the clipboard, such as several photos, pastes itself, not what was copied before it.
- A file of the chat that can't be saved, such as a guide over the PDF that is open in another program, says why, and its button stays for another try. It left the lasting message that the canvas couldn't start. Any other failure of the window shows in a note that goes again.
- A recipe of several messages ends where one of them is stopped, fails or runs into a limit, and the chat says how many weren't sent. It went on with the next one, so that each had to be stopped on its own.
- The objects that a message points to come back into the field with it where the agent didn't read it, as its words and files did.
- Cropping, choosing a side or a curve, a path of the pen and the measure end as another tab is chosen. They went on there and changed the object of the same number in the other drawing.
- Escape during a drag takes its guides and lengths off the canvas, and puts a point of a path back, which was moved all the same once the button was let go.
- Another tool chosen takes the handles, the points and the measure of the one before off the canvas, and the length measured off the status bar.
- A tab pressed and let go outside of the tab bar no longer sticks to the pointer.
- Each press of an arrow key moves the selection, however fast they come. In a large drawing, one pressed before the last was drawn got lost.
- The start page of a new tab lists the projects opened and saved since, and follows the language chosen, also in the sheet of the first start.
- A project opened in place of the empty drawing, or another machine chosen for it, shows its artboard as large as fits, where it kept the zoom of the empty one. The other tabs fit with the window as well as the first while their view isn't moved.
- *Close Tab*, *Close Other Tabs* and *Duplicate Tab* of the search with Ctrl+K act on the tab that shows, no longer on the one whose menu was opened last.
- An arrow key on the tab of a drawing goes to the next tab alone. It also nudged the selected object, and as the next drawing showed by then, it moved the object of the same number there.
- Enter presses the button that has the focus again, such as Save in the question about unsaved changes, where one shape is selected. It started to edit the points of the shape instead, and made a rectangle or a circle a path.
- The keys of a sheet stay in it. Escape closes it and leaves the selection as it is, and Delete, the arrow keys and the letters of the tools no longer act on the drawing behind it, nor do the arrow keys in the + menu or on the edge of the sidebar. A button that the Tab key reached keeps its keys as well.
