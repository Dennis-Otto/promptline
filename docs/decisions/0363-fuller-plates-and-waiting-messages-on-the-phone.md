# Each plate takes the most material, plates that the nesting emptied go, and the phone shows messages written meanwhile

- Status: accepted
- Date: 2026-12-10

## Context

The user wants nesting onto several plates to move parts between the plates and check whether a part fits better onto another plate. In a box of their own, nesting over all plates had laid the lid and all the small parts onto the first plate, and each large panel alone onto a plate of its own.

Nesting laid the plates one after the other: the first took as many parts as fit, from all of them, and what it left went onto the next. Of the ways that it tried for a plate, it kept the one that left the fewest parts out. That gathers the small parts on the first plates and pushes the large ones onto the last, whose rest then is small.

The user also saw that messages written while the agent works don't show in the chat of the phone. The window shows such a message over its field until the agent reads it at its next step; the phone had only the chat as the app logs it, which takes the message in once the agent reads it.

## Options

1. **Look back after the nesting.** Each part of the last plate tried onto each plate before it, that plate laid anew with the part. Tried on 17 drawings of 30 to 40 parts on A3: it never moved enough to save a plate, and seldom a part, as the plate laid anew with one more part lays its own parts as before; it took 2 to 7 s more each time.
2. **Each plate takes the most material.** Where a plate comes after it, the way that lays the most of the parts by their area beats one that lays more of them; one that lays all still comes first.
3. **Several whole nestings with other rules, the best kept.** As long again for each rule.

## Decision

Option 2, and plates that the nesting emptied go.

- **Fuller plates.** `shapeNestSteps` takes `onward`: where what is left goes on onto a plate after this one, a way that lays all the parts comes first, then the most area laid, then as before. `plateNestSteps` asks it of every plate but the last it may lay onto, so that a nesting kept to one plate (`plates: false`, variants) still lays as many parts as fit.
- **Plates that go.** A plate at the end that held something before and nothing after the nesting goes; one that was empty before stays, as the user added it.
- **Messages written meanwhile on the phone.** Main keeps the messages that wait for the agent's next step, a new list at each change, and the phone gets them with its chat: at its end, dashed and marked to be read at the next step, as over the field of the window. One that the agent read shows as written while it worked, as in the window. The list empties as the turn ends; what the agent never read goes back into the field of the window.
- On 12 drawings of 40 rectangles on A3, the plates were as many as before, and the rest of the last plate was larger on 10 and the same on 2: from 67 to 78 %, from 73 to 87 %, and so on. It takes no more time.

## Consequences

- Each plate a nesting lays tries all the parts still to lay, from every plate after it, so a part goes onto the first plate where it fits best by area.
- Small parts no longer gather on the first plate: they fill the gaps beside the large parts of later plates.
- The window and the chat show the same ways as before, one plate after the other.
- A part that a plate leaves out doesn't come back to that plate: a nesting that swaps parts between plates stays an idea for later.
