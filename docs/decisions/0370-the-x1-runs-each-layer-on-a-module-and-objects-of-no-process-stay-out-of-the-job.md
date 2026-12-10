# The X1 runs each layer on a module, and objects of no process stay out of the job

- Status: accepted
- Date: 2026-12-10

## Context

The X1 takes modules besides its CO2 of 55 W: a diode of 20 W, a fiber of 30 W, a UV of 5 W and a MOPA of 60 W. The user engraves with the diode and cuts with the CO2, and asked the chat to choose them; Promptline had no way to say which module runs what, so xTool Studio ran everything on the CO2. The user also asked for objects that xTool Studio leaves out of the job, as its switch of the processing of an object does.

xTool Studio's own projects of the X1 (`Tutorial-X1-Box-Blue.xs`, which engraves with the diode and cuts with the CO2) show both: the values of a profile name the module as `"laser": "20@blue"` beside the power and the speed, and the mode of the device lists the objects switched off in `ignoredDisplayIds`.

## Options

1. **A module in the values of each layer's laser**, beside power, speed and passes. A layer without values would have no module.
2. **A module of each layer's own, else the settings' for its process.** The settings say what holds for every project, such as engraving with the diode; a layer may differ.
3. **Only a setting**, with no choice for a layer.

## Decision

Option 2.

- **The settings.** `cutModule`, `scoreModule` and `engraveModule` choose the module of each kind of work, the CO2 unless chosen; an engraving of areas and of pictures alike. The sheet of the settings has them under *Laser modules of the X1*, and the chat's `set_laser_modules` sets them.
- **A layer's own.** `Layer.module` runs a layer on another module; the layers panel of a drawing on the X1 has a menu of the modules for each layer of a laser, which shows the module that runs it.
- **The values.** `Material.modules` holds the standard values of a material for the other modules. A change of a module, by the settings, the chat or the menu, sets the values of the drawing's material for the new module as the same step, and a material chosen sets the values of each layer's module; a layer whose material has none keeps its values, and the chat hears of them. xTool keeps its values of the diode behind a login, so Promptline knows those of xTool's own project of the X1 for soft plywood of 3 mm only, which it gives its birch and poplar plywood of 3 mm.
- **What a module engraves by.** xTool Studio's description of the X1's parameters (`meta/tuner/tuner.json` of its extension) shows other values for an engraving on each module. A picture on the diode, the fiber, the UV or the MOPA goes by its dot duration and DPI where the galvo swings (`galvoLightMode: fourAxis`), not by a speed. An area goes by speed and lines per cm (`density`), and the beam (`galvoLightMode`) is a choice on every module but the CO2. `Laser` gains `lines`, `dpi`, `dot` and `beam`; `laserFields` names those that xTool Studio shows for a process on a module, and the layers panel shows just those. The export writes them as xTool Studio's keys, and the import reads those that the module shows.
- **The export.** Each profile of the X1 names its module, and the device lists the watts of the modules, as xTool Studio's own projects do. An object of no process, of its own or by its layer, is in `ignoredDisplayIds`, and the import brings back a module other than the CO2.

## Consequences

- A drawing follows the settings where its layers name no module: the same project goes to xTool Studio on other modules after the settings change, which is what the user asked for.
- The diode's values of pictures are those of an area with the beam straight down, which xTool's own project grounds; values of dots for pictures with the galvo swinging are missing, and a test grid finds them.
- The diode's values of other materials than plywood of 3 mm are missing; a test grid finds them, and the materials sheet doesn't yet edit the values of a module other than the CO2, which the chat's `update_layer` and the presets of the layers do.
- Not checked in xTool Studio itself yet: that it opens each object on its module and switched off as the file says. The format follows xTool Studio's own projects.
