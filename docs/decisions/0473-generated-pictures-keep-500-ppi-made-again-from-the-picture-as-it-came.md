# Generated pictures keep 500 PPI of their size, made again from the picture as it came

- Status: accepted
- Date: 2026-12-14

## Context

The user wants generated pictures always in high resolution, ideally always at 500 PPI, so that the same engraving settings always give the same result: the pixels per inch shape the engraving as much as the settings do.

Before, a picture from ChatGPT came at 1024 or 1536 pixels and kept them at every size. Placed 100 mm wide it had 260 PPI, at 300 mm 87 PPI, and the same settings engraved it differently each time. A picture too coarse was warned of, and **Make sharp ×2/×4** made it larger once, by a factor, not to a density.

## Options

For the density:

1. **The lines per mm of the laser** (254 dpi on the X1). The density would change with the machine, and a picture moved to another machine would need new pixels.
2. **500 PPI for every generated picture,** as the user asked. Every engraving of the X1, the O1 and the C1 takes at most this many, so the engraving gets the same pixels whatever the machine, and a size changes nothing but the count.

For when and from what:

1. **Once, when the picture comes.** A later size would scale the pixels again, and each scale costs sharpness.
2. **After every step that places a picture or gives it another size, from the picture as it came,** which the project keeps as `unscaled`. A size made smaller and larger again ends as sharp as before.

For how:

1. **The model first, then Lanczos to the exact size,** and an export that waits for both. Real-ESRGAN takes a minute or more for a picture of 1024² (71 s on the machine of the measurement, up to four minutes on slower ones), so every placement and every resize would hold up an export for that long.
2. **Two phases.** Lanczos makes the exact 500 PPI in a worker of the window in a moment, and an export waits only for this. Where the picture grew by more than a twentieth, Real-ESRGAN then makes it sharp, tile by tile, and the window keeps what the model made, so that the next size takes it at once.

For the history:

1. **A step of its own for each new pixels.** Undo would take back the pixels but leave the size, and a new step would follow at once.
2. **Part of the step that caused it,** where that is still the newest step and nothing is undone. Undo takes the size and its pixels back as one. Where another step came between, it is a step of its own.

For photos:

1. **Every picture at 500 PPI.** A photo or scan of the user would change without being asked.
2. **Generated pictures only,** and a photo where the user asks: **Bring to 500 PPI** in the inspector, or `bring_picture_to_500_ppi` for the agent.

## Decision

Generated pictures keep 500 PPI of their placed size, made again from the picture as it came after every step that places them or changes their size: first by Lanczos, which an export waits for, then where they grew by Real-ESRGAN. Each change joins the step that caused it. Opaque pictures are kept as JPEG at quality 0.92, those with clear parts as PNG. A picture of more than 50 million pixels at 500 PPI keeps as many as that, in its proportions. Photos stay as they are unless the user brings them to 500 PPI.

The picture as it came is the source for everything: a crop, a cleared background or a spot changed by the model becomes the new `unscaled`, so that the next size starts from the edited picture.

This departs from two defaults of the request: the model doesn't come before the exact resample, and an export doesn't wait for the model. Waiting for the model would hold up every export for minutes after a resize; the two phases give the export the exact 500 PPI at once, and the model's detail comes after, as the bar above the canvas shows.

## Consequences

- The project files grow: a picture of 300 × 300 mm is 5906 × 5906 pixels, a few MB as JPEG (1.2 MB for the synthetic picture of the measurement), beside the picture as it came.
- A resize takes the window about 7 s for such a picture by Lanczos, in a worker, while the window stays responsive (95 % of its ticks within 13 ms; one stall of about half a second while the canvas draws the new picture). The window needs about 1 GB more while it works.
- Real-ESRGAN after it took 71 s more for that picture, download included.
- `upscale_picture` refuses a picture that keeps 500 PPI, and the inspector offers **Bring to 500 PPI** instead of **Make sharp ×2/×4**.
- Undo after a resize brings back the pixels of the size before, from the history, without making them again.
