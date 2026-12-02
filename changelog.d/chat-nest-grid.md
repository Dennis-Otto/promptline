### Features

- **Nesting by shape:** "Verschachteln" packs parts by their real outlines, not their boxes. The points of a star reach into the gaps of the next, and the gap between parts is measured to the lines themselves. The nester tries several orders and strip widths and keeps the one that leaves the least material over. Ten stars of 90 mm take about 28 % less than before. A part may lie half round, which keeps the grain of wood; with "Teile drehen", in any step of 15°. The agent's nest_objects nests the same way.
- **Links in the chat:** an address in your message is loaded for the assistant, which has no web of its own. A picture or a PDF goes with the message as a file, which the assistant can place on the drawing. A page, an SVG or a text goes in as its text. Where an address can't be loaded, the assistant is told why.
- **Tables in the chat:** the assistant's answers show Markdown tables, such as a price per item, as tables with aligned columns, and headings as headings.
- **Material test with labelled axes and a title:** "Leistung (%)" stands upright beside the powers and "Geschwindigkeit (mm/s)" over the speeds, each number centred on its row or column. An optional title, such as the material, goes over the grid, to tell several tests apart. The agent's add_test_grid takes the title and the words of the axes too.
- **Arrow keys on every number:** the arrow keys up and down step every number of the inspector, such as the teeth of a gear, the points of a star or the sides of a polygon. Shift steps by 10 and Alt by 0.1.
- **The X1 by default:** a new document has the working area of the xTool X1, 615 × 320 mm.

### Bug fixes

- **Bemaßen is a toggle:** a second click takes the dimension lines of the selection away again, instead of stacking another set. Sets that earlier clicks stacked go at once too.
- **The material test reaches xTool Studio with its values:** on an artboard that is no machine's working area, the project for xTool Studio now names the X1. xTool Studio then takes the power, speed and passes of each square.
- **The artboard is no longer hidden behind the chat:** at the start and as the window or the sidebar change, the artboard fits into the space beside the sidebar until you zoom or move it yourself.
- **The chat field stays at the bottom:** only the messages scroll above it. The text above it no longer jumps with each letter you type, and the newest message stays in view as the field grows.
