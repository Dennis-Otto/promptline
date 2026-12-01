### Features

- **Helpers:** an object can be a helper, "Hilfsobjekt" in the inspector, such as a circle that a text takes its radius from or a line to measure from. The canvas draws it as a thin purple line and the tree names it in purple; the project keeps it, but no export to SVG, DXF or PNG takes it, and neither the lengths of the cuts nor the check of the fabrication count it. The chat sets it with `update_object` and `helper`.
