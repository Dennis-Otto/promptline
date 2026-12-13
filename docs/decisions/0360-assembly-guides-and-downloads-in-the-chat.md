# Assembly guides as a PDF, and downloads in the chat

- Status: accepted
- Date: 2026-12-09

## Context

The user wants the chat to make assembly guides as a PDF: detailed, with pictures, professional and easy to follow. A design of Promptline knows its parts, their outlines and their sizes, and the chat has the pictures that the picture model made. What the agent lacked was a way to lay that out as a document.

The user wants the chat to offer the PDF to download, as a chat on the web does, not a dialog that pops up on its own. Pictures of the chat should download the same way.

## Options

1. **A page of HTML, printed as a PDF by Electron.** Promptline lays the guide out itself, with the outlines of the parts as SVG, and a hidden window prints it with `printToPDF`.
2. **A library that writes PDF,** such as pdfkit or pdf-lib. That means a new dependency, and the layout of each element by hand, in points.
3. **The agent writes the PDF itself,** with tools of its own. The chat's agent has no tools but Promptline's, and its own layout would look different each time.

For the download: a save dialog as soon as the guide is made, or a card in the chat with **Download** and **Open**.

## Decision

Option 1, and a card in the chat.

- **`make_assembly_guide`.** The agent gives the title, the steps and, where it wants, the parts, the tools, the time, how hard it is, pictures of the chat for the cover and one or more for every step, tips, cautions and a last word. Promptline lays out a cover, a page of what the user needs with the parts lettered A, B, C…, and the numbered steps, on A4 with the page numbers at the foot. Without parts named, each group is a part, else each object on a layer that is cut. The tool refuses steps that name letters that the guide hasn't, parts that draw nothing, and steps without a picture: the user wants one or more in every step, and a guide came with pictures for a few steps only. A step that shows only pictures that other steps show too is refused as well, by what the pictures hold, whatever their names: the user wants a picture of each step, and the same picture in every step would show none.
- **The print.** A hidden window with `javascript: false` and the sandbox loads the page from a file of its own, which goes again after, and prints it with its own CSS for the page. The page has no script, and every text in it is escaped.
- **The card.** The PDF goes into a folder of its own among the files of the chat, and the chat shows it with its name and size. **Download** saves it where the user chooses; **Open** opens it in the program of the system. The card stays in the chat of the project.
- **Pictures.** The slideshow and a picture chosen download the same way: by their file where the chat holds it, else by the picture itself. Main saves only files of the chat, or the data of a PNG, a JPEG or a PDF, and opens only PDFs of the chat.
- **Lines on the canvas.** The user saw the cut lines strong on the phone and faint on the PC: the phone draws each line 1.5 pixels wide, the window drew a cut of 0.1 mm at its own width, less than a pixel at most zooms. The window now draws no line thinner than 1.5 pixels of the screen, by the scale of the view and of the object. A wider line keeps its width; the view made of its material shows the width of the burn, and the previews and the exports draw each line as it is.

## Consequences

- No new dependency: the PDF is Chromium's own, with its fonts and its text that can be searched and copied.
- The look of a guide is the same each time, and a change of its CSS changes every guide.
- On the canvas, a line thinner than 1.5 pixels shows wider than it is cut; its width shows in the inspector and in the view made of its material.
- A guide downloads after a restart of the app only while its file is still there: the chat keeps its card, not its bytes.
