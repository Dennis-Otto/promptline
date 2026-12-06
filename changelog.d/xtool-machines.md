### Features

- **Your machine on the artboard:** the inspector of the artboard makes it the working area of the xTool X1, O1 or C1 with one button, and "Save as my machine" keeps any other size as a machine of your own, with its name, the finest detail it makes and the lines per mm at which it engraves. The export to xTool Studio and the check go by the machine that the artboard names, also when you turn it.
- **A check that knows the machine:** besides what lies beyond the artboard, the check now finds parts beyond the working area of the machine, processes that the machine doesn't offer (such as cutting on the O1), lines that two objects share and the laser would follow twice, parts to cut whose outlines cross, and details or gaps narrower than the kerf of the layer or the finest detail of the machine. The assistant gets the same findings with check_document, lists the machines with list_machines, and sets one with set_artboard.
- **Raster engraving at the machine's resolution:** two more kinds of dots, Jarvis–Judice–Ninke and Stucki, which stay calm in even greys. A picture is engraved at the lines per mm of its machine, or at its own in the new field "Lines/mm", so that xTool Studio gets the dots one to one. The dots are made in the background, so the window stays responsive with a large photo, and zoomed in, the canvas shows each dot sharp, as the laser burns it.

### Bug fixes

- **Optimised pictures in the chat:** "optimize" of engrave_picture now gives the dots of Floyd and Steinberg, as the button in the inspector does, instead of Atkinson's.
