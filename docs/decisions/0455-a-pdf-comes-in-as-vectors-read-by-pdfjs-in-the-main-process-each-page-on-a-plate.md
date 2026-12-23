# A PDF comes in as vectors, read by pdf.js in the main process, each page on a plate

- Status: accepted
- Date: 2026-12-13

## Context

The user buys templates to cut, and many come as PDF or as Illustrator files. Promptline took SVG, DXF and pictures; a PDF went to the chat only as a document that the model reads, so the agent drew it again by eye or placed a picture of it, neither true to size. The user asked for a PDF imported as vectors: lines, curves, rectangles and clips, true to size, the colours on layers, text as outlines where the PDF has them, pictures where they lie, every way the window takes files, and in the chat.

## Options

1. **pdf.js of Mozilla, under the Apache License 2.0, in the main process.** Its operator list gives each page's paths, colours, clips, fonts with their glyph outlines and pictures, as a renderer gets them, without drawing.
2. **A PDF library of its own.** Parsing the content streams, fonts, filters and encodings of real PDFs again is years of work.
3. **Other libraries.** MuPDF and Poppler are AGPL or GPL, with native code; pdf-lib writes PDFs but doesn't read their drawings.
4. **The renderer of the window.** CanvasKit draws pictures, not paths.

## Decision

Option 1, with the build of pdf.js for Node.

- **Reading.** `src/main/pdf-read.ts` loads pdf.js only when the first PDF comes, waits for the fonts and pictures that each page depends on, and hands their operators to `pdf-draw.ts`, plain code that follows the state of the graphics: transforms in mm, 1 pt being 25.4/72 mm, stroke and fill colours in RGB, grey or CMYK, line widths, clips, forms, marked content of hidden layers, text as the outlines of its glyphs, Type 3 glyphs by their own operators, and pictures as PNG. `pdf-import.ts` turns it into objects: an upright rectangle stays a rectangle, everything else is a path.
- **Clips.** A clip that is a convex polygon or a rectangle cuts the lines; for any other clip, a path that it hides stays out, and one that reaches beyond it comes in whole and is counted. A picture is cut to its clip by its pixels.
- **Text without outlines.** A font that the PDF only names, such as Helvetica, has no outlines in the file. Promptline doesn't put in another font in its place, which would cut the wrong letters: the text stays out, and the window or the tool names it with its place and size.
- **Pages.** The window puts the first page on the plate shown and each further page on a plate of its own, up to 50, the simplest for the user: nothing to choose, and every page there. The agent can name the pages. Beside variants, which take no new plates, only the first page comes in.
- **Layers.** A layer for each colour, its line or else its fill, without a process until the user gives one, as an SVG comes in; pictures on a layer for raster engraving. The agent can put all of it on one layer.
- **Illustrator.** An `.ai` file saved with *Create PDF Compatible File* is a PDF inside; one without is refused with that hint.
- **Every way in.** *Import*, a drop on the canvas, a paste (a copied file first, else PDF data where no SVG comes with it), and the chat's `import_pdf`, which reports the pages, plates, boxes, layers, text without outlines and what changed. `import_svg`, `read_svg` and `add_picture` refuse a PDF and name `import_pdf`.
- **Size of the app.** The installers take only the Node build of pdf.js, its character maps and its WebAssembly decoders. The canvas that pdf.js would render with, 37 MB of native code, stays out: Promptline only reads. The one thing that pdf.js took from it to read, a matrix with which it makes an outline of a glyph of Type 3 that is a bitmap, `GlyphMatrix` gives, in the tests as in the app. pdf.js writes two warnings about the missing canvas to the console when it first loads, which only a terminal shows.

## Consequences

- Gradients and vertical text stay out, patterns come in black and dashes solid, on a layer of their own since they are mostly folds; what a soft mask covers comes in whole. The import names each.
- Glyphs of bitmaps, as in old TeX fonts, come in as the outlines of their pixels.
- A PDF of more than 20,000 paths and pictures on one page is refused, as one of more than that would make the window slow.
