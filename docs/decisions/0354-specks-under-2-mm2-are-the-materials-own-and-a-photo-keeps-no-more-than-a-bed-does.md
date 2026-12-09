# Specks under 2 mm² are the material's own, and a photo keeps no more than a bed does

- Status: accepted
- Date: 2026-12-09

## Context

A photo with the X1 failed for the user with "The bed is wrong: … at most 500 loops". The camera had found a piece with more than 500 loops: each dark speck of a grainy material counted as a hole or a burn of it. The zone kept the margin of 3 mm from each speck, too. On a made-up cork board, that gave 393 holes and a zone of 124 loops. The window then blamed the X1, because every error of Promptline's own read as a refusal of the device.

## Options

What a speck of the grain is:

1. A burn, as before, told apart from the grain by its darkness.
2. The material's own when it is smaller than 2 mm², however dark.

What a photo with too many outlines does:

1. The bed refuses it, as before.
2. The photo keeps only what a bed keeps, the largest outlines first.

## Decision

Option 2 in both cases.

- **Specks.** A gap in a piece smaller than `MIN_HOLE`, 2 mm², is filled before the mask, the zone and the outlines are made. Darkness can't tell a speck from a burn: the specks of cork are as dark as burns, and 177 loops stayed.
- **Bounds.** `boundedZone` and `boundedPieces` keep at most `MAX_ZONE_LOOPS` loops, `MAX_ZONE_POINTS` points and `MAX_BED_SHAPES` outlines. They keep each piece's outline first, then its largest holes, and the largest pieces first. They cut before the pieces are numbered, so the window, the chat and the document still number them alike.
- **Errors.** An error that isn't the device's own is the problem `failed`, worded "Promptline couldn't finish this". "Refused" stays for what the X1 or the C1 refused.

## Consequences

- **Grainy material** gets one piece and a zone without a hole for each speck.
- **A burn smaller than 2 mm²** no longer keeps objects 3 mm away. Burns and holes from 2 mm² up still do.
- **A photo with more than a bed keeps** loses its smallest holes, then its smallest pieces, and is never refused.
- **Material whose grain is coarser than 2 mm²,** such as dark streaks of oak, may still show holes along the grain.
