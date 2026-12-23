### Bug fixes

- **An SVG or a DXF from the chat makes up for the kerf** of the layer that cuts, as *File > Export* and xTool Studio do. Its parts came out smaller by the kerf, 0.15 mm for plywood, and its holes larger.
- **Boxes, gears, hinges, locks and cake toppers from the chat go onto the layer that cuts,** as those of the + menu do. They lay on the layer that engraves and went to xTool Studio with the standard cut of the material, or without a material with next to no power, whatever you had set for cutting. A living hinge that the chat drew there was engraved rather than cut.
- **The inspector shows every number whole:** a radius of 20.25 mm could stand there as 20.2, and a height of 18.19 mm lost its last digit too, without a sign that there was more.
