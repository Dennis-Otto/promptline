### Added

- **Material tests that become presets, and a kerf test.** *Material Test…* in the + menu lays out a grid of powers and speeds around the values of your material to engrave, score or cut, each cell on a layer of its own with its values, labelled, which xTool Studio and the SVG keep. After lasering, click the best cell and choose *Save as Preset…*: its values become a preset of the material, such as *Dark*. *Kerf Test…* lays out a comb of slots and a tab: the slot that holds the tab tight tells the kerf, which a click in the inspector keeps for the material. The chat does the same with `make_material_test`, `make_kerf_test` and `save_preset` with a cell.

### Changed

- **The chat's `add_test_grid` is now `make_material_test`**, which takes ranges of power and speed, each from and to in steps, instead of lists of values.
