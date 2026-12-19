### Performance

- **Saving the plates for xTool Studio takes half the time.** The pictures of the O1's print passes
  are made side by side, a few at a time, and several plates are packed at once, with the very same
  files: a large project of ten plates and 14 files went from 11 s to 5.5 s, and from half a minute
  to 8 s on a busy computer.
- **A PNG export no longer holds up the window.** The picture of the artboard is drawn and encoded
  beside the window, byte for byte as before, so the canvas and the chat keep answering while a
  large drawing takes its seconds.
