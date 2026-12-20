### Performance

- **Adding or removing a part of a large design sends the window a few bytes.** Each such step sent the window the ids of every object on every layer again, 110 KB for a design of 10,000 parts; now it sends only what changed in the layers, less than a kilobyte. The window shows the very same design.
- **The agent reads a large drawing and its print passes again sooner.** The boxes of the objects and the share each print pass covers are kept while the object or the picture stays the same, so a second `get_document` or `list_print_passes` doesn't work them all out again.
- **Tracing a photo in colours no longer holds up Promptline.** The check for the steps of the pixels in the traced drawings runs beside the app instead of in it, which held everything up for half a second with a large photo. The drawings and the warning are exactly as before.
