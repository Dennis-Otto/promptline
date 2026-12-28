---
title: Results
description: "How a job came out in Promptline: a click on too light, good or too dark, what to try next time by plain rules, and the values that are proven for a material."
---

# How it came out

The values of a material are a start; the right ones come from what you see on the bench. *How did it come out?* asks for that in words with a click, suggests what to try next time, and remembers what worked.

## A click after the laser

Once you say of a file of an [order](orders.md) that it ran, a small sheet asks of each process that did how it came out:

| Process | Too little | | Too much |
| --- | --- | --- | --- |
| Cut | Not through | Good | Burnt edges |
| Engrave | Too light | Good | Too dark |
| Engrave slate, glass, acrylic, metal | Too faint | Good | Too strong |
| Score | Too faint | Good | Too deep |
| A blade of the C1 | Not through | Good | Too deep |
| A pen, foil or embossing of the C1 | Too faint | Good | Too strong |
| Print on the O1 or the C1 | Too pale | Good | Too strong |

Click what fits and leave out the rest. A photo, kept small, and a note are optional. *Later* closes the sheet; *How Did It Come Out?…* at the file in its order opens it again. Something that belongs to no order goes the same way: *How Did It Come Out?…* in the sheet of a material asks about the drawing that is open where it is of that material, or about the values that the material starts with.

## What to try next

Below your click stand the new values beside the old ones, with the reason. Nothing changes by itself: *Next Time Like This* makes them the values of the material for that process and that module of the X1, in the preset whose values ran or as its standard values, and *Also in this drawing* gives them to the layers of the open drawing that have the old ones, as one step that undo takes back. *Keep as It Is* leaves everything alone; the result is noted all the same.

The rules are plain ones, in this order:

1. **What is proven comes first.** Where other values came out good on this material and lie in the right direction, they are the suggestion.
2. **Between two sides, the middle.** One was too light, another too dark: the values lie between them. Where two results contradict each other, or lie too close together, only a material test tells, and the sheet offers one.
3. **Else a small step,** 10 %, and 15 % for a cut that wasn't through:
    - Too little: more power, as that takes no longer; at full power slower; and one more pass, each of them faster, before a cut gets so slow that it chars.
    - Too much: faster before less power, as that is done sooner. A picture that goes by its dots rests shorter on each instead.
    - A blade of the C1 gets a little more or less pressure. A material keeps only values of the laser, so this goes to the drawing alone.
4. **Never far.** No step leaves what the module takes. On Promptline's own materials, none goes beyond three times or below a third of the strength that they start with; for a material that you made yourself, Promptline knows no such start, so only the range of the module holds. The third time in the same direction, the sheet offers a [material test](xtool-devices.md#material-tests), which finds the place sooner.

These are rules of thumb. They know neither a dirty lens nor a wrong focus nor a damp board; a material test confirms what they say. For a print there is no value to change, so the sheet says in words what helps. A material that no laser may burn, such as PVC, gets no suggestion.

## What is proven

The sheet of the materials shows the results of each material below its example photos: on top the values that are proven, such as *proven 2×, last on 7 Dec 2026*, then each result with its values, your word, its photo and its note, and what the material took after it, so that you see the way to the right value. The last word on the same values counts: values that came out good once and too dark later are no longer proven. A result entered by mistake goes with the bin beside it; the values of the material stay.

Promptline keeps the last 40 results of each process of a material, for each laser module and tool on its own. They come along to your other computers with [the shared library](orders.md#on-your-other-computer).

## In the chat

Right after a file ran, the plain words are answered on your computer, without the agent and its quota: *That came out well*, *The engraving is too dark*, *Not through*, and then *Next time like this* for what is suggested.

The agent has the same: it lists the results, notes what you say of a job, also with values that you name, and makes the suggested values those of the material once you agree. It takes proven values before the standard ones, and says so.
