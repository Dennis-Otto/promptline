# A part says how thick it is where its sheet is another

- Status: accepted
- Date: 2026-12-22

## Context

Promptline took one thickness for all parts of a design: that of the assembly, else that of the drawing's material. Many kits are of two sheets or three: walls of 3 mm on a base of 5 mm, or a front of 2 mm acrylic in a wooden box. Such a kit couldn't stand in the 3D view. Its thick parts were drawn too thin, and because Promptline took a slot to be as wide as the one material is thick, `assemble_parts` joined none of them. `make_flat_parts` reads the thickness of each board from a model and lays those of another sheet onto plates of their own, but had to leave them out of the 3D view, and so out of the guide and the letters.

## Options

1. A thickness for each plate. A sheet belongs to a plate, and a part drawn on it later has its thickness at once. But a plate is where a part lies for the laser, not what it is: `nest_objects` moves parts between plates, and so does the user. A base moved onto the plate of the walls, to look at it or to nest it, would become 3 mm thick, and the assembled piece would fall apart without anyone touching it. Plates are also removed and numbered anew.
2. A material for each plate, with its values for the laser, its kerf and its price. It is what the laser needs in the end, but it changes the layers, whose values belong to all plates, the export, the prices and every picker of a material. It is a project of its own, and it has the same trouble with a part that moves.
3. A thickness in the placement of a part, beside where it lies and what it is glued on.

## Decision

Option 3: `thickness` in the placement, in mm, only for a part that isn't as thick as the material.

- **It goes with the part.** Nesting, another plate, a new place and `assemble_parts` leave it as it is. Undo takes it back with the step that set it.
- **The plate follows from its parts.** Where the placed parts of a plate all have the same thickness of their own, that is the sheet of the plate. A part placed from it later takes it over without being asked, which was the best of option 1, and `list_plates` names it.
- **None is the default.** A part without one follows the material, also when the user chooses another. The chat's sheet of the same thickness as the material is none either. So a project of before is the same document as before, and an older Promptline, which leaves a field alone that it doesn't know, opens a new one with all its parts as thick as the material.
- **It counts wherever a part is thick:** in the 3D view and apart, in the pictures, guides and videos, in the fit, the contact and the marks, in the build in SolidCraft, in papercraft, and in the least web of the check. Functions still take the thickness of the material, and each part's own comes first (`thickOf`), so that no caller can forget it.
- **A slot takes the part that goes through it.** Each slot, gap and tab of a part knows how thick a part it is made for, by its own width or depth. Two features meet only where each fits the thickness of the other part. The fit looks at the edges of each part once for each thickness that the assembly has.
- **The laser is told apart from the model.** The values of the laser stay on the layers. Where a layer cuts parts of two thicknesses by the same values, the check says so (`other-sheet`), as 5 mm doesn't come apart by the values for 3 mm; on a layer with values of its own a part is fine. The quote reckons such a plate at the price of the material and says so.

## Consequences

A kit of several sheets stands, fits, comes apart and goes into the guide as it will be built, and the parts list says how thick each part is. `make_flat_parts` leaves nothing out for its thickness.

The price for a plate of another sheet is wrong until a plate has a material of its own, and so are the values of the laser until the user gives its parts a layer of their own. Option 2 can come later: it would give a plate a material, whose thickness a part placed from it takes as it does now.
