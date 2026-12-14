# The detail photo matches its photos where they overlap and blends their light and their detail apart

- Status: accepted
- Date: 2026-12-14

## Context

The user tried the detail photo on an X1. The nine photos of the close camera came out mixed into each other, with things shown twice: not one photo, but nine.

xTool Studio keeps the raw photos of its own close-up photos, its photos made straight at 24 px/mm, and its stitch parameters. Read-only, without moving the X1, these served as ground truth: seven raw photos at 4208 × 3120 and four of xTool Studio's straight photos of one close-up. xTool Studio's own stitch of them had failed, so there was no joined result to compare with. Promptline keeps no raw photos of its detail photos.

What was wrong, in turn:

- **Before #484.** The photo wasn't turned before it was made straight, though the calibration describes it turned a quarter to the left. It was made straight about 90 mm from where the material lay, so its content filled some 57 % of the frame. The frame and the offset from the laser's spot were xTool Studio's for another camera. Each photo therefore lay scaled, turned and shifted: that is the mixing that the user saw.
- **After #484, on the real photos.** Each photo made straight at the right height matches xTool Studio's own within about 0.06 mm. The turn, the mirroring, the lens, the perspective at the material's height and the crop are right.
- **What #484 left:**
  - The seam was a feather of 20 mm, the photos averaged across it. Where two photos disagree even by 0.3 mm, everything in the overlap shows twice, side by side.
  - Nothing measured the overlap. With the material's top a few mm off the height given, or the head stopping a little off, the photos differ by up to 0.35 mm at a seam (the real photos) and up to 0.75 mm (a 2 mm error, synthetic).
  - The head moved and the camera took its photo at once, while xTool Studio waits about 1.5 s.
  - The fill lamp lights the middle of each photo more than its edges. A sharp seam shows that as a step of light.

## Options

How the photos meet:

1. Average them across a wide overlap, as before.
2. A sharp seam in the middle of the overlap.
3. Two bands: the light, in blocks of 2 mm, blended across all of the overlap; the detail, each pixel less its own light, blended within 1 mm in the middle.

How each photo finds its place:

1. Where the head was, at the height given.
2. Match each two that overlap and fit all at once: one scale for the whole, from the material's real height, and a shift for each photo, from where the head really stopped.

## Decision

Option 3 for the seam and option 2 for the place.

- **Matching.** Each photo, made straight, is reduced to its detail: grey less its mean over a few pixels. Each two that overlap are compared by normalised cross-correlation within 4 mm, coarse first, then fine. The peak gets a parabola for a fraction of a pixel. An axis counts only where its best match is clearly better than one 0.5 mm away. Lines in one direction thus count only across them. A peak at the end of the reach counts for nothing.
- **The fit.** Least squares over all matches, with one scale and a shift for each photo, the shifts held gently at 0. A match more than 0.75 mm off the fit is left out, and the fit made again. Two things keep the photos where they were: a scale beyond 10 %, or a shift beyond the reach.
- **Laying again.** The scale gives the material's real height: a photo made straight too near the camera shows the material smaller. Each photo is made straight again from its raw photo at that height, and laid where its shift says.
- **The wait.** 1.5 s after each move, as xTool Studio. A stop now takes about 7 s.
- **Live.** After each photo, the canvas shows the detail photo so far as the bed's photo under the drawing, at 2 px/mm, clear where no photo lies yet. The bar above the canvas counts the photos. Its button and Escape cancel after the photo of the moment, as the sheet's button. The sheet steps aside while the photos land. The chat's `capture_detail_photo` shows the same on the canvas.

## Consequences

- On real photos of an X1, the photos meet within 0.17 mm after the fit at the right height. Started 4 mm off, the fit finds the height again within 0.02 mm, and the seams meet within 0.13 mm. One weak diagonal pair stayed at 0.47 mm.
- On nine synthetic photos through the X1's real camera model, the material 2 mm higher than given and the head up to 0.3 mm off, the seams meet within 0.13 mm. Before, the same test was up to 0.75 mm off.
- The raw photos are kept in memory until the detail photo is done, some 1.5 MB each.
- A plain material, with nothing to match, keeps the photos where the head was, at the height given, as before.
- The fit still hasn't run with the head moving on a real X1. The photos it was tried on came from xTool Studio.
