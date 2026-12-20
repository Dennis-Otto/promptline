### Features

- **Test the fit before the big cut, and the whole design fits.** A click on the slot of a
  kerf test that fits now asks whether to bring the design to that kerf, and lists each
  change, such as *Box 1 0.1 mm → 0.2 mm*: every box with finger joints and every hinge,
  latch or lock that makes up for a kerf of its own is drawn again with it, each part where
  nesting put it, together with the layers to cut and a parameter named `kerf`, as one
  step that undo takes back. The press fits of pins and axles follow on their own. *Apply to
  the design* in the inspector of the test, or *Apply the Material's Kerf to the Design* in
  the search of the commands, does it later; a box or kit changed by hand stays as it is.
- **The agent offers a kerf test before the first big cut.** Where the kerf of the material
  is still an estimate and a box, a kit or a press fit depends on it, the agent offers a kerf
  test to cut first, and brings the design to the kerf that fits with the new tool
  `apply_kerf`; where you don't want one, it goes on.

### Bug fixes

- **Hinges, latches and locks with a kerf of their own fit after the export.** The SVG and
  DXF of a layer with a kerf no longer make up for the kerf of their parts a second time, as
  they already left out the panels of a box.
