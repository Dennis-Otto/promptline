# Names of a list are kept with their design, and read before they are laid out

- Status: accepted
- Date: 2026-12-27

## Context

Since [decision 0799](0799-another-name-in-a-design-is-drawn-not-set-in-a-font.md), the picture model draws another name into a finished design. Cake toppers, baubles and signs come by the dozen, though, each with another name. One name takes about 55 seconds and two pictures of the user's plan, so that twenty names take twenty minutes and may reach the limit of the plan halfway. A picture model can misspell, and nobody reads twenty outlines on the plates letter by letter.

## Options

1. Draw each name straight into a copy on the canvas. It is the shortest way, but a list that stops leaves half of the pieces, a name drawn again has to find its copy, and a misspelled one is on the plate before anyone reads it.
2. Keep a job for each list, with how each of its names stands, and go on with that job after a stop. The same name in the next list is drawn and paid for again.
3. Keep the drawn names with the design, whatever list asked for them, and read off how a list stands: what is drawn is done, the rest is new.

## Decision

Option 3. A folder in the app's data has a file for each design, found by its outline in any size, also from a piece that was made of it, with the drafts of every name that was drawn into it and the list that the user made last. A list is drawn in one job of pictures, a name after the other, and each name is kept as soon as it is there. So a list that stopped at a limit, by the user or with the app goes on with one click, and a name that was drawn once costs nothing again, also one that was drawn alone. What the next name would fail for too, such as the limit or a key, stops the list; any other failure leaves only its own name behind, unless three fail in a row.

Nothing goes into the drawing before the user has looked: the sheet *Names from a List…* spells each name above the design that has it. Laying them out is a series like any other, whose pieces take the outline with their name in place of the text of a font, so that the plates, the quantities, the order and the texts of the design work as they do there.

The spelling isn't checked here. Tesseract, which reads the text of pictures on the computer, read 91 of 140 names right that seven script fonts wrote cleanly, and one of five that the picture model had drawn, and how sure it was of itself said nothing about which. A hint that is wrong for every third name that is right would teach the user to ignore it.

## Consequences

A piece knows the name it has, but not that a list made it, so a list never changes pieces that lie on the plates: laid out again, they come again. The file of a design that no list used for longest goes once there are more than sixty. A design with two marked names takes no list, as a row has one name; both can be marked as one.
