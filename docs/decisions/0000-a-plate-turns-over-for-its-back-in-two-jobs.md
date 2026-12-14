# A plate turns over for its back in two jobs

- Status: accepted
- Date: 2026-12-14

## Context

The log analysis of 13 December found a puzzle box whose parts are engraved on both faces. The agent drew the front and the back as two separate plates. It then worked out by hand where the back of each part would lie once turned over, and it got the mirror wrong. Nothing said how the blank finds its place again in the laser, and the files gave no order.

The 3D model had a way to say that a part's engravings lie on another plate turned over (`Placement.back`). The plates themselves knew nothing of it.

The user wants this to work as one job, in the window and through the chat agent:

- a front and a back side;
- the back mirrored about the axis that the user picks;
- the back landing exactly on the front, by a jig or frame that the first pass makes;
- the two passes in order for xTool Studio;
- a step in the assembly guide that turns the blank over.

## Options

For where the back lies:

1. **On the same plate, as a second layer set.** The plate would no longer be one job, and the check, the nesting and the files would all need to tell sides apart.
2. **On the next plate, which holds the back.** Each plate stays one job and one file, in order. The bar, the files and the check name the sides.

For how the back is drawn:

1. **Mirrored, as the laser sees the front.** The user would draw mirrored writing.
2. **As it reads once turned over**, which is also where it lies in the laser then. The plate of the back shows the front's parts turned over as a guide.

For how the blank finds its place:

1. **The user lines it up by eye, or with the camera.** This is not exact enough for engravings on small parts.
2. **A jig: the front's job cuts the blank out of the sheet last.** The sheet stays and holds the turned blank in its hole, so the place is exact, as long as nothing moves.
3. **A frame: the front's job scores four corners round the blank** onto what it lies on. This is for material that can't be cut out, and for the C1, whose blade cuts no hole to hold the blank.

For when the parts come out:

1. **In the front's job.** The parts would fall out before their backs are engraved.
2. **In the back's job, turned over too.** Both sides are done before anything comes loose.

## Decision

- **Where the back lies:** the next plate (`plateBacks`, each `{plate, flip, align, blank?, margin?}`).
- **How the back is drawn:** as it reads once turned over.
- **How the blank finds its place:** a jig or a frame, the jig unless told, the frame on the C1.
- **When the parts come out:** in the back's job, turned over too.
- **The blank:** the box of what the front makes with 5 mm round it, kept on the plate, unless given.
- **The flip:** the blank turns about its own middle line, sideways or upside down. So the blank lands on itself, and the hole of the jig holds it.

`plateDocument` makes the two jobs, so the file for xTool Studio and *Open in xTool Studio* give them in order, named *front* and *back*:

- the front's job without the front's cuts, with the blank cut out or its frame scored last, on a layer with the values of the drawing's layer that cuts or scores;
- the back's job with the front's cuts turned over.

The window shows the front turned over on the back's plate. The check warns of engravings of the back off the blank (`off-blank`). Nesting leaves both plates alone. `make_assembly_guide` puts a step to turn each blank over at the start of the guide, with a picture that Promptline draws itself. The inspector of a plate and the chat's `set_plate_back` do the same: make it two-sided, turn sideways or upside down, jig or frame, one side again. The tool refuses where it can't, instead of only saying so in its description: on the O1, for a back, with variants, and with a jig on the C1.

## Consequences

- Two-sided parts need no manual mirroring, and the back's engravings land on the front's parts by construction.
- The blank must stay where the first job left it. The guide says to tape it down and keep the focus.
- A plate inserted for a back moves the later plates, their names, machines, backs, the bed photo and the 3D backs (`Placement.back`) one place on; removing it moves them back.
- A back can't hold parts of its own to cut on the same sheet: they would fall out of a blank that was turned.
