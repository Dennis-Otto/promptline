### Features

- **SVG files from the chat:** send SVG files with a message, such as "place these eight on the board, all the same size, as large as they fit", and the chat places them with the new tool `import_svg`. Each drawing becomes a group named after its file, and all take one size: the longer side of what each draws, without the empty margin of its file. With fill, the tool finds the largest size at which nesting fits them all onto the material, or the artboard, and nests them there.

### Bug fixes

- **The chat hung on SVG files:** asked to place SVG files that came with a message, the agent tried them as pictures, then read each file and wrote its paths out again, which took many minutes and looked as if the chat hung. It now places them with `import_svg` in seconds.
