### Bug fixes

- The pictures of an assembly guide show engravings dark, burnt into the wood, never in the colours of their layers.
- Each new part of a step comes out of its place the way that it goes in: a wheel along its axle, a clip from above along the opening of its slot, a windscreen off its face. Parts show see-through only where they really hide the new ones.
- A step that would lift a part out through parts placed before it, with its arrows through their wood, is refused with the order that puts the part in first, such as a windscreen before the bonnet. `place_parts` takes such an order without placing the parts again.
- `place_parts` and the check of a build find a finger or a stem inside another part also away from the edges of its box, as the stems of the mirrors of a windscreen placed too high, and `place_parts` says so at once, without a build.
- The list of the parts of a guide shows one of several copies of a part at its own size with how many there are, and each part with its holes, so that wheels with different bores no longer look alike.
