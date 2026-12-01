### Features

- **Kerf compensation:** a layer that cuts has a field for its kerf in mm in the panel of the layers, and the chat sets it with `update_layer`; the export of SVG and DXF moves each closed cut outline of the layer half the kerf outwards, its holes inwards, so that parts and holes come out at their sizes, while the document keeps them as drawn.
