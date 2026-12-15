### Performance

- **Opening and saving for xTool Studio no longer holds up the window, with the very same files.**
  The project for xTool Studio is now made beside the window, and its pictures are packed side by
  side on several cores instead of one after the other, so a large project with many pictures
  opens in xTool Studio and saves its plates sooner while the window keeps answering. Each file is
  byte for byte the one it was before. The DXF export is made beside the window too.
- **Print passes and alignment marks are quicker on large drawings.** The pictures of print passes
  are read beside the window when they go to xTool Studio, when their masks are measured and when
  the chat previews them, and placing alignment marks on a plate no longer searches every layer
  for each object.
- **A nesting shows each try without copying the whole drawing.** While a nesting, a series or a
  detail photo searches, the window gets only what each try changes, not every picture of the
  drawing ten times a second, so large drawings stay smooth while they are nested.
