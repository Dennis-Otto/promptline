### Features

- **Vectorize for the laser:** "Für Laser vektorisieren …" in the inspector of a picture, and the assistant of the chat with vectorize_picture, turn a picture into a drawing for the laser:
  - **Outlines** become smooth Bézier curves with sharp corners where the picture has them, instead of the steps of its pixels: a circle is a few curves, a square four lines. They go filled on a layer that engraves vectors.
  - **Middle lines** of line art become single lines on a layer that scores, for drawings to score rather than fill.
  - **Prepared by the AI:** the picture model first turns a photo into a clean black line drawing or a silhouette on white, then it is vectorized.
  - The picture goes, unless you keep it, and the drawing can be saved as an SVG file too.
