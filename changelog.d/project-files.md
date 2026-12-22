### Bug fixes

- **Save As and Export ask before they write over a file.** Where you typed a name without its ending, Promptline added `.promptline` or `.svg` and wrote over a file of that name without a word. The dialog comes again with the whole name now, and asks.
- **A save counts for its own tab.** If you chose another tab while a large project was still being written, its tab went on showing changes, and a new project asked a second time where to save it. *Save As…*, *Export…* and *Import…* stay with the project that you chose them for as well.
- **What an older Promptline doesn't know isn't lost silently.** A project that a newer Promptline saved says so as it opens where it holds more than this one knows, before a save would take it away. The same goes for a chat that can't be read and for a file whose bytes got damaged.
- **Files are whole or not there.** A full disk or a crash in the middle leaves the SVG, DXF, PNG or PDF that you exported before, and no half file for xTool Studio.
- **Why it didn't work, in your language:** a full disk, a file that another program has open, a disk that isn't connected or a name that is too long is said in words, with what helps, and no longer as `ENOSPC: no space left on device`.
- **Pictures that you paid for come through** also where the disk is too full to note what they cost.
