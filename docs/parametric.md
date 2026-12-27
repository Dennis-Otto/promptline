---
description: "How parameters, formulas, parametric shapes, constraints, objects that follow a side and the feature tree keep a design in Promptline true when a number changes."
---

# Parametric design

A design in Promptline keeps its relations, not only its numbers, so that "make it for 4 mm plywood" changes one parameter and everything that depends on it follows. [Decision 0040](decisions/0040-everything-is-parametric.md) explains why. This page shows what is there today, by hand and for the agents.

## Parameters and formulas

The document has named parameters, such as `thickness = 3` or `width = 120`, each a number or a formula of others. In the inspector, the place, the size, the corners and the stroke of an object and the numbers of a [parametric shape](#parametric-shapes-and-parts) take a formula that starts with `=`, such as `=width/2 - kerf`. Every other number takes a sum without parameters, such as `90/2`, and keeps what it makes.

A formula has `+ - * / ^`, brackets, `pi`, and `sqrt`, `abs`, `round`, `floor`, `ceil`, `sin`, `cos` and `tan`, in degrees, and `min` and `max`, whose values a semicolon parts, as a comma writes a decimal number: `max(10; width/2)`. A minus sign at the front goes with its number before a power, so `-2^2` is 4; write `0-2^2` for −4.

The object keeps the formula and follows every change of a parameter in the same step of the history. The button with the brackets next to a field inserts a parameter. A formula that refers to itself, directly or through others, is refused with the chain that makes the loop. So is a value that a field can't take, such as a width of 0 mm, also where a parameter would make one: the message names the object, and nothing changes.

The numbers of a parametric shape or part take formulas too: the sides and the radius of a polygon, the points of a star, the length and the width of a slot, the teeth of a gear, and every other number of a part of the + menu. The outline is drawn again from them; a count, such as the teeth, is rounded to a whole number, and a value that makes no shape is refused. The numbers that follow a parameter change together, such as the screw and the wider nut of a T-slot.

The name of a parameter is a field as well: another name there, such as `thickness` in place of `t`, goes into every formula that has it, of the other parameters and of the objects, in one step, and no size changes.

Agents use `set_parameter`, with `rename` for another name, and write formulas with `update_object`.

## Parametric shapes and parts

The + menu adds shapes and parts that keep the numbers they are drawn from: a polygon, a star, a living hinge, a gear, a dovetail joint, a T-slot, a tag, a coaster, and a **slot** with round ends, such as for a screw that slides or a strap. The slot is centred, as long overall as its length and as wide as its width, its ends true arcs for the laser. The inspector changes the numbers, and the outline follows.

Agents use `add_part`, with the type and its numbers, and with `id` to change one; it also adds a kerf comb whose slots follow the thickness of the material. The + menu has the [kerf test](xtool-devices.md#material-tests) in its place, which keeps the kerf that it shows for the material and brings the design to it: each box and kit with a kerf of its own is drawn again by its numbers, and a parameter named `kerf` or `Fuge` that is a number takes it, with every formula that follows it, as one step.

A **cake topper** from the + menu is a name to cut, in a font of its own, standing on one stake in the middle or on two: its letters are welded into one piece, united where they touch and joined by short connectors just above their line where they don't, the dot of an i to its stem, and along a bar under them unless that is switched off. Its group keeps the name, the font, the height of the capitals, the stakes with their length, width and point, and the bar; the inspector changes them, and its outline is drawn anew. Agents use `add_cake_topper` and `update_cake_topper`.

*Stretch…* of the context menu of a path makes it longer or shorter at a cut across it, such as the stakes of a topper, also of one that was imported: what lies beyond the cut moves, and the straight lines across it grow or shrink. A topper of Promptline keeps its new stake length. Agents use `stretch_path`.

A **hinge, latch or lock** from the + menu is a kit of parts to cut that moves: a pin hinge for a lid, a sliding latch, or a number lock with its code. Its group keeps its numbers, sized by the thickness, the play and the kerf, and the inspector opens its sheet again to change them. *Lid on a hinge* gives a box with finger joints a lid that the hinge opens, and *Living Hinge for a Bend…* of the context menu cuts a living hinge across a part by its bend. Agents use `add_mechanism`, `update_mechanism` and `add_living_hinge` ([Hinges, latches and locks](3d.md#hinges-latches-and-locks)).

*Fit the Slots or Scale…* of the context menu scales a kit of plates, such as a plane, while its slots stay as wide and its tabs as long as the material is thick, or brings the slots and tabs of a kit drawn for another thickness to yours. Agents use `scale_keeping_slots`, with `from` for the width that the slots have now, or `keep_slots` of `transform_objects`.

The same welding joins the letters of any text or path, with *Join* under *Letters* in the inspector, in *More… → Make*, and *Bridges* holds the islands of letters, such as the middle of an O, as a stencil needs them. Agents use `weld_letters` and `add_stencil_bridges`.

A **jigsaw puzzle** from the + menu fills an area, or covers the picture selected, with pieces to cut.

- **Its numbers.** The columns and rows of pieces, the size of the knobs in % of a piece, a seed, and a frame in mm around the pieces, 0 for none. Each line between two pieces has a knob into the one or the other, as the seed decides: another seed, other knobs. The inspector changes each number, and a resize fills the new area with as many pieces.
- **Over a picture.** The pieces cover the picture, turned with it, and the frame lies around it. The lines go onto the top layer that cuts, or onto a new one; the picture stays on its own layer to engrave.
- **The chat.** Agents use `add_puzzle`, with a picture or an area, and with `id` to change one.

## Constraints of a path

The points of a path can be kept true by constraints, which the solver PlaneGCS keeps after each change:

- a **pin**, which holds a point where it is, or on a point of another object, which it then follows wherever that object goes: a corner of a rectangle or a picture, the middle of an ellipse, or a point of another path, with an offset if it should stay beside it;
- a point kept **on** another point of the path, at a **distance** from it, or **symmetric** to it about a side of the path;
- the curves that meet at a point kept **tangent**, without a kink, as the handles move;
- a side kept **horizontal** or **vertical**, or at a **length**;
- a side kept **parallel**, **perpendicular**, at an **angle** to or **equal** in length to another side of the path.

Select a point with the point tool: the inspector shows the constraints of the point and its side, and how many degrees of freedom the path has left. A button that needs another point, side or object waits for the click on it and says so below the buttons; Escape lets it go. *Symmetric* takes the other point first and then the point that starts the side to mirror about. *Pin on …* takes a click near a point of another object. The canvas marks every constraint next to its side, and the list in the inspector takes one off with its button. A constraint that contradicts the others is refused and names them.

Agents use `constrain_side`, which returns the degrees of freedom left, and `unconstrain_side`.

## Objects that follow a side

An object can follow a side of another path or of a rectangle, whose sides count clockwise from its top, or the way round a circle or an ellipse, clockwise from its right. It keeps its centre on a point of that side and moves with it whenever the path moves or changes, in the same step, so that one undo takes both back. An example is a hole that stays at the middle of the side of a panel.

- **Where along the side:** a share of its length, from 0 % at the point where it starts to 100 % at the next.
- **How far across it:** a distance in mm; positive is inside a path drawn clockwise, as rectangles and boxes are.
- **At what angle:** where asked, the object keeps an angle to the side and turns with it, such as a slot that stays across the edge of a panel. Empty keeps its own angle.

In the inspector, *Follow a side* waits for a click on a side of a path or a rectangle, and Escape gives it up. The row then names the side, with fields for along, across and the turn, and a button that lets it go. The canvas marks where a selected object keeps its centre. Dragging the object slides it along its side, at the distance across where it was dropped, and turning it keeps its new angle to the side.

*Spread along the side* makes a row of them: the object and copies of it, as many as its count says, evenly along the side, each at the middle of its share and each following the side, so that the row keeps its spacing when the side changes.

An object can follow one that follows, a few rounds deep; those that follow each other in a ring stay where they are put. Where the path is deleted, its followers stay where they are; they never go over to a shape drawn after it. A path never moves for its follower: this is a relation, not a constraint of the solver.

Agents use `follow_side` with `path`, `side`, `at`, `offset` and `turn`, and without `path` to let go, and `spread_along_side` with a `count`.

## Objects on the centre of another

An object can keep its centre on the centre of another object instead, such as a text in the middle of a plaque or a hole in the middle of a panel, at a distance right and down from it. It moves with the other whenever that one moves or changes its size, in the same step. In the inspector, *Centre on an object* waits for a click on the other object, and Escape gives it up; the row then names it, with a button that lets it go, and the canvas marks the centre. Dragging the object gives it a new distance. An object keeps its centre on a side or on another object, not both: choosing one takes the place of the other.

Agents use `centre_on` with `on`, `dx` and `dy`, and without `on` to let go.

## Texts along a curve

A text can run along another path, rectangle or ellipse instead of a line of its own, such as the name on a round badge.

- **On the curve.** Its letters stand on the curve, the middle of the text at a share of its length, and a distance above it lifts them off it. Flipped, the text reads the other way along the curve at the same place, as along the bottom of a circle from the left.
- **With the curve.** The text follows the curve whenever that one moves or changes its shape, in the same step, and dragging the text slides it along the curve.
- **In the inspector.** *Along a curve* in the section *Bend*, under *More… → Shape*, waits for a click on the curve, whose place there becomes the middle of the text. A text in a font of the computer follows once the app has read the font, as it does when the window shows the text.

Agents use `text_along` with `curve`, `at`, `offset` and `flip`, and without `curve` to let it go.

## Texts that take a radius

A text can also stay where it stands and take only the radius of another object for its bend, such as a text whose arc matches the edge of a round coaster beside it: the radius of a circle, the middle radius of an ellipse, or that of the circle through the start, the middle and the end of a curved path. A distance adds to it, as for a text that runs a few mm outside the circle, and *Up* and *Down* choose the side of the circle. The text bends anew whenever the radius changes, in the same step. In the inspector, *Take a radius* in the section *Bend* waits for a click on the other object; *Straight* lets it go, and the cross keeps the radius as it is.

Agents use `text_radius_from` with `from`, `offset` and `down`, and without `from` to keep the radius.

## The feature tree

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/screenshots/features.dark.png">
  <img src="images/screenshots/features.png" alt="The panel Features: the parameters of the clock, and below them each object that follows them, such as the wheels whose module is a formula." width="1280">
</picture>

The panel *Features* shows how a design is built, as a program of CAD does: the parameters, each with how many objects read it, and then every object that something parametric makes or keeps. Each comes after the objects it depends on, indented by how deep it lies, with what it comes from in a line below its name: its shape or part, the parameters its formulas read, its constraints, the side it follows, the centre it keeps, the curve or circle of a text, the object it is pinned on, or the box it is a panel of. A plain drawing isn't in it. A click on an object selects it.

Agents read the same tree with `get_feature_tree` before they change a design that others depend on.

## Templates

A template of the library keeps the parameters that its formulas need. Those that are numbers are its fields: putting it in, you give each a value or keep its own, and every field that names it is computed from that. Where the drawing has a parameter of the name already, the template brings its own as `width_2`, and its formulas name that one. A template moved to another place lets go of its formulas of x and y, which would put it back.

A name that is part of an outline, as `mark_name` marks it, is a field as well, with the name that it has now: another one is drawn by the picture model and takes its place in the design, as [another name in a design](pictures.md#another-name-in-a-design) says. Where a text of the template says `{Name}`, both take the same name.

Agents use `list_templates`, `insert_template`, `save_template` and `rename_template`, which deletes one too.

## Helpers

An object can only help to draw, such as a circle that a text takes its radius from, a line to measure from, or a side that holes follow. *Helper* in the inspector makes the selected objects helpers: the canvas draws each as a thin purple line and the tree names it in purple, and they keep every relation. No export to another format takes them, neither SVG nor DXF nor PNG, and neither the lengths of the cuts nor the check of the fabrication counts them; the project file keeps them.

Agents set it with `update_object` and `helper`.
