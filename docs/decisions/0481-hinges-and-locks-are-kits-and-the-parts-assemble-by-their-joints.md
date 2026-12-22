# Hinges and locks are kits sized by the material, and the parts assemble by their joints

- Status: accepted
- Date: 2026-12-14

## Context

The logs of the chat showed two kinds of slow work. They are one record because one pull request carries both, and the number of a record is that of its pull request.

- **Mechanisms by hand.** The agent drew hinges, latches and locks from rectangles and circles, and often got them wrong. Webs round a pin were thinner than plywood keeps, and pins sat in holes without play, so nothing turned.
- **Placing by hand.** Before it placed the parts in 3D, the agent thought for 221 s over a puzzle box and for 376 s over a plane of slotted plates, part by part with `place_parts` and `set_joints`. The user asked for the parts to go together by themselves, in SolidCraft and in the 3D view of Promptline, with one call for the agent.

The same pull request also shortens the stakes of cake toppers and scales kits while their slots keep the thickness of the material. These need no decision of their own: each is a plain step of the document, as `transform_objects` is.

## Options

For the mechanisms:

1. **Generic shapes and a rule in the description of the tools.** The agent ignores rules that only a description states.
2. **Kits drawn from a few numbers, kept by their group,** as the box and the cake topper are kept. Each kit is checked when it is made, and the window and the chat refuse the same numbers.

For the assembly:

1. **Keep placing by hand,** with better hints for the agent. It stays slow, and the user can't do it in the window.
2. **A solver of constraints over all the parts.** It is general, but heavy, and hard to explain when it fails.
3. **Rules by what made the parts:**
   - A box of the generator goes together by its own numbers.
   - A kit knows where its parts go on the box it belongs to.
   - The remaining parts join by their slots and tabs, one at a time, each kept where the fit of the parts says it fits.

## Decision

Option 2 for the mechanisms and option 3 for the assembly.

- **Three kits:** a pin hinge for a lid, a sliding latch and a number lock with its code.
  - The thickness, the play (0.2 mm unless given) and the kerf size every part.
  - Every web round a hole or beside a slot keeps at least `minWeb`. That is the web that the check of the drawing asks for (`webWidth` of `web.ts`: 80 % of the thickness, at least 1.5 mm, plus the kerf), taken with the widest kerf of the materials, 0.2 mm. One rule serves both, so the check never finds a web of a kit thin.
  - Every pin, axle, bolt and bar keeps at least 0.1 mm of play.
  - Numbers that break either rule are refused with the least value that works. The sheet of the window and `add_mechanism` refuse alike, as the rules of the agent are refusals of its tools.
- **A living hinge for a bend** takes the slits of the "hinge" generator. They run as long as the middle of the material round the bend, between webs that bend rather than break.
- **A box with a hinged lid** has a lid without fingers, so that a pin hinge opens it.
- **The assembly** places each part as the rules of option 3 say:
  - A box goes together as its numbers say. Each panel is placed even where nesting turned or mirrored it on its plate.
  - Each kit goes on a box: a hinge on a hinged box, other kits on a box with a lid. `on` sends a kit elsewhere, or keeps it on its own.
  - A box holds one kit of a kind. Two boxes with a hinge each get one each, and a second latch for one box goes together on its own, as both would lie in the same place.
  - A kit that doesn't fit its box goes on the next that takes it, else together on its own, and the answer says why.
  - Plates join by their slots and tabs:
    - a tab into a mortise of its length;
    - two open slots crossed;
    - a part through a mortise as long as it is wide, as a wing through a fuselage.

    Each way is tried both ways round. The one kept is where the fit of the nearby parts finds no finger inside another and no slot empty.
  - Tests, samples, spares and jigs stay out. Parts that nothing joins lie beside the others, by name.
  - The result is one step of the document that undo takes back. It holds the placements and joints that `place_parts` and `set_joints` would have made.
- **The fit checks take the overlap of a press fit.** Outlines that make up for the kerf widen the fingers and pins and narrow the slots and holes, so in the drawing they overlap by as much as the kerf. One rule in `fit.ts` serves the fingers and the pins of the check of the drawing:
  - **Fingers.** A point of a finger counts as inside another part only where that part also holds the points beside it along the edge, `FIT_PRESS` = 0.4 mm away. That is the give of the material (`PIN_TOLERANCE`, 0.2 mm) plus the widest kerf of the materials. Before, every box with a kerf, such as the box sheet's default of 0.1 mm, was wrongly said to lie wrong.
  - **Pins.** A pin is `pin-tight` only where it reaches into the material round its hole further than `PIN_TOLERANCE` plus the kerf by which the outlines of its box or kit overlap.
  - **Open slots.** A slot open at the edge of a part is measured as a hole is, by the rectangle of its walls. The search for the joints takes a slot up to 0.6 mm or a quarter of the thickness off, so that a design for another sheet still comes together; the check says that its boards don't go in.
  - **Turning holes.** A hole that turns on its pin by a hinge of the assembly is never `pin-loose`, such as the knuckles of a lid or the discs of a lock.

## Consequences

- One call assembles:
  - A hinged box with its hinge, latch and number lock, 27 parts, goes together in about 50 ms, with no part wrong and every moving part with its joint.
  - The plane and the crossed cards of the tests go together in under 200 ms.
- The window does what the chat does. *Assemble in 3D* opens the 3D view, and the parts come together there. The agent's call offers the same view in the chat and, with `solidcraft`, builds it in SolidCraft.
- The check of a build reports inside lengths a little shorter where parts really run into each other: the points at the ends of an overlap no longer count.
- Only the three kits know their places on a box. Other mechanisms that the agent draws need `place_parts` as before. A slot joint needs slots and tabs as wide as the material, within a quarter of its thickness, at least 0.6 mm.
- A kit made from too few or overlapping parts on its plate stays loose and is named, rather than placed wrong.
