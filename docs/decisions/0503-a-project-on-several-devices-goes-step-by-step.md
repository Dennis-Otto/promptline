# A project on several devices goes step by step, each step on its device, with the offset between them measured once

- Status: accepted
- Date: 2026-12-15

## Context

The user makes projects on more than one device, such as a picture that the O1 prints and the X1 or the C1 then cuts out of the same card. [Decision 0476](0476-each-plate-is-made-on-a-machine-of-its-own-and-turns-over-for-its-back-in-two-jobs.md) gave each plate a machine of its own. A print and its cut on the same material still lay on one plate of one machine. *Open in xTool Studio* sent the whole plate to that machine, and the check reported a cut on the O1, which the O1 can't do.

The user asked for four things:

1. A bar of the steps. It shows each step in order, such as "1 · O1 prints → 2 · X1 cuts". Each step has its own *Open in xTool Studio*, a state, and the device that comes next.
2. The offset between two devices, measured once by a printed test.
3. The checks across devices that xTool Studio makes.
4. The time and the cost of each device in the price and in *Prepare an Order*.

The chat agent does all of it too.

What xTool Studio does comes from its installed files, read only:

- **`DEVICE_COMBINATIONS`.** These are its checks across devices:
  - after the O1, a laser warns of a print higher than 2.5 mm (`DT002_THEN_LASER_PRINT_THICKNESS_WARNING`);
  - the C1 refuses one higher than 3 mm (`mandatoryPrintThicknessLimit`);
  - the C1 cuts material up to 3 mm on its adhesive 12-inch mat and up to 2 mm on its electrostatic mat.
- **The calibration of the C1.** It asks for "the number of the line group with the greatest overlap", an integer between 1 and the number of groups.
- **The O1's print.** The head sweeps at 24,000 mm/min with a run-up at each end, and lays ink in layers of 0.016 mm. Studio prices ink by the bottle: colour 125 ml, white 290 ml, varnish 125 ml.

## Options

How the objects of a plate go to their devices:

1. The user moves each part to a plate of its device.
2. Each object goes by its process, on the same plate:
   - on a plate of the O1, its print stays on the O1, and its cut and score go to the cutter;
   - on a plate of the X1, a print and cut goes to the O1 first, and the X1 cuts its outline.

What the agent may open before the step before it is done:

1. Anything; the window warns.
2. Nothing, unless the user said in so many words that it goes all the same. The window asks first.

Where the offset between two devices comes from:

1. The user types it in mm.
2. A test that the O1 prints and the second device makes lines on. The user reads off the groups, as the C1's calibration does.

## Decision

Option 2 each time.

- **Steps.** A step is one job of xTool Studio on one device. The steps come from the document through one function, `projectSteps`:
  - plate by plate;
  - on each plate, the O1 first and then the device that cuts what it printed;
  - `madeBy` routes each object by its process.

  On the O1 a layer of print and cut is its print, as its own menu calls it. The cutter of an O1 plate is the X1 unless the workflow names the C1. The C1 prints with its own ink, so its plates stay on the C1. A plate of two sides stays on its machine. The document keeps a `workflow`: the cutter of each plate, the mat of the C1, and the state of each step (`open`, `opened` or `done`). It is set by its own operation, which undo takes back.
- **Passes.** `printPassesOf` is the hook for the passes of a print (bundle P). Today it gives one pass of colour over white. Where it gives several, each pass becomes a step of its own, keyed `plate:o1:pass`.
- **The bar of the steps.** The bar sits above the canvas and shows only where the drawing takes two or more devices. Each step has:
  - a box that the user ticks once the device made it;
  - its *Open in xTool Studio*, which opens only that step;
  - its state.

  On an O1 plate the bar also offers the cutter (X1 or C1), and on a C1 step the mat. Then come the device that comes next and a button for the offset of each pair. The title bar's *Open in xTool Studio* opens the next step of a plate of several devices. Opening a step marks it opened.
- **The job of a step.** It holds the step's objects alone, on the working area of its device. They are moved by the offset kept for the pair of the print before it, and a print-and-cut becomes a cut there. The job keeps no workflow, so the same step opens its file again.
- **Order.** Opening a step whose material goes through a step that isn't done asks the user first. The default is *Cancel*. `open_step_in_xtool` and `set_step` refuse it unless the agent quotes the user's own words as `anyway`, which the chat must hold. The check warns of a step opened or done too early (`step-order`).
- **The offset.**
  - **The test.** The O1 prints two scales of 29 numbered line groups, in X and in Y, and three crosses. The second device makes a line beside each printed one, each group at an offset of its own from −2 to +2 mm, finest near nothing; the X1 scores, the C1 kiss cuts.
  - **Reading it.** The user enters the groups of greatest overlap. The offset kept becomes the one it had plus the group's offset. A second test starts from the offset kept, which makes it finer. A group at an end says that the offset may be larger.
  - **Keeping it.** The settings keep the offsets by pair (`o1>x1`, `o1>c1`), up to 20 mm. Bundle M's mark alignment can take them as a first guess.
- **The checks.**
  - `print-height` warns where a laser cuts a print higher than 2.5 mm.
  - `print-limit` is an error where the C1 cuts one higher than 3 mm.
  - `too-thick` is an error where the material is thicker than the C1's mat holds or the O1's 216 mm.
  - `step-order` warns of a step opened or done too early.

  Each is keyed by its step, so it can be let stand.
- **Time and cost.**
  - A laser's time is the job time of its step.
  - The O1's time is its setup plus its sweeps over the box of the print, one per 0.87 mm and layer, at 400 mm/s with 60 mm of run-up. The constants are fitted to Studio's estimate for a 303 × 393 mm print in its logs.
  - The O1's ink is its coverage times the layers: white 0.41 µl and colour 0.1 µl per cm² and layer. It is priced by the bottle at Studio's prices, which the settings keep.
  - The C1's time is its lines and its moves at 200 mm/s.

  Where the O1 or the C1 makes any of it, the price and the order give each device's time, and the price gives the ink.

## Consequences

- One plate of the O1 can hold a print and its cut. The check holds the cut to the X1's or the C1's working area and processes, not the O1's.
- A drawing of the O1 alone, or of the X1 alone, shows no bar and opens as before. Its price is now the time of its device: on the O1, the sweeps and the ink instead of a laser's time.
- The chat has `list_steps`, `set_step`, `open_step_in_xtool` and `measure_device_offset`. `open_in_xtool` refuses a whole plate of several devices and names the steps.
- Promptline starts no job and contacts no device. Each step and each part of the test only opens in xTool Studio.
- These have not been tried on real devices yet:
  - the offset test;
  - the O1's time and ink, which are a model fitted to one log;
  - the checks of the print height, which matter only once bundle P gives prints of several layers.
