### Performance

- *Smooth Paths* takes a tenth of the time, and works off the window for many or long paths, which says above the canvas that it does. A thousand small shapes of a traced picture stopped the window for 14 seconds.
- Pasting, grouping and pointing the chat to thousands of objects no longer stops the window. Shapes pasted from another program came in 11 seconds for 4,000 and come in a tenth of a second, a group of 4,000 took 3 seconds, and *Add to Chat as Reference* on a group of 2,000 took 5 seconds.
- The Tab key goes from object to object at once in a drawing of 10,000 objects, where each press took over 2 seconds.

### Bug fixes

- An arrow key on the tab of a drawing goes to the next tab alone. It also nudged the selected object, and as the next drawing showed by then, it moved the object of the same number there.
- Enter presses the button that has the focus again, such as Save in the question about unsaved changes, where one shape is selected. It started to edit the points of the shape instead, and made a rectangle or a circle a path.
- The keys of a sheet stay in it. Escape closes it and leaves the selection as it is, and Delete, the arrow keys and the letters of the tools no longer act on the drawing behind it, nor do the arrow keys in the + menu or on the edge of the sidebar. A button that the Tab key reached keeps its keys as well.
