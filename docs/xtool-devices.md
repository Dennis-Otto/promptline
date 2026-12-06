---
description: "How Promptline reaches the X1 and the C1 of xTool: what it asks each one for, what moves, and what has been tested."
---

# The xTool devices

Promptline complements xTool Studio: jobs stay there, as [decision 0031](decisions/0031-promptline-complements-xtool-studio.md) says. From the devices themselves, Promptline takes only what helps to place a design on the material: a picture of the bed and, on the X1, the thickness of the material. It reaches each device in its own network, after the user pairs it by the button on the device.

| Device | Picture of the bed | Thickness | What moves | Tested |
| --- | --- | --- | --- | --- |
| X1 | A photo of the overview camera in the lid or the close camera at the head, made straight onto the artboard in mm | The red dot measures where the user clicks on the picture, after a message box of the system asks | The measurement by the red dot and the detail photo move the head; the measurement also the bed where the material lies low | The photos on an X1; the red dot and the detail photo not yet |
| C1 | The last scan of its line scanner, made straight onto the mat in mm by the calibration that the C1 keeps | The C1 measures no thickness | Nothing: Promptline starts no scan | The pairing and the last scan on a C1, within 0.3 mm of xTool Studio |

## The sheet *xTool devices*

The button in the title bar names the device that the drawing is set up for, *xTool X1* for instance; it opens a list of the X1 and the C1, as *File › xTool Devices…* does. Each row shows the working area of the device and its IP address, or that it isn't paired; a check marks the device that the drawing is set up for.

- **Switching.** A click on a device uses it: the artboard takes the working area of that device, 615 × 320 mm for the X1 or the 304.8 mm mat of the C1, and a picture of the bed from the other device goes. This is one step, which undo takes back ([decision 0247](decisions/0247-the-device-chosen-in-the-sheet-sets-the-artboard.md)).
- **Pairing.** *Pair a device* searches the network for both kinds at once, the X1 by its broadcast and the C1 by mDNS, and lists what answers. An IP address can be typed in as well: Promptline asks a C1 there first, then an X1. The device then waits for its button, and once paired, the drawing uses it.
- **Removing.** The bin in a row forgets the pairing and the key it keeps; to link the device again, pair it again.

## X1

The X1 speaks over WebSockets on port 28900 with a certificate of xTool's, which Promptline checks against xTool's root and pins at the pairing ([decision 0217](decisions/0217-promptline-links-to-the-x1-for-its-camera-only.md)). The sheet of the laser takes a photo with the fill light on, finds the material and the zone where objects belong, and aligns the camera with a test cross. Before the photo the camera measures the light that went on, as long as xTool Studio lets it: 3 s when the light goes on in the dark, 2 s when it gets brighter. A photo that still comes out more than 3 % blown to white is taken again, a second later, up to three times, and the least bright of them is kept.

After a photo, the largest piece of material suggests its preset, such as *Looks like poplar plywood · Use*.

- **How.** Its mean hue, chroma and lightness and its texture, how much its grey changes half a millimetre on, lie nearest the look of light wood (poplar or birch), walnut, MDF, cardboard, card, white or black acrylic, leather or slate.
- **Use.** The button chooses the preset and sets the laser of each layer for it, as one step; the thickness stays, as the photo was made straight for it.
- **A guess.** The sheet says *perhaps* where two looks lie close, and suggests nothing where none does; it never switches by itself. Walnut and leather, or white card and white acrylic, look alike, and clear acrylic isn't found at all. The looks are first guesses from the colours of the materials, not yet measured on photos of an X1.
- **The chat.** `capture_bed` tells the agent the same suggestion with its certainty, and the agent can look at the photo itself.

Nesting keeps the parts on the zone found, and the inspector says how many more of a selected part fit there beside what lies on it already, such as *7× more fit*; *Place* puts the copies there as one step.

A series can go onto the pieces found, such as wooden tags or slices of a branch laid out on the bed at random. Under *Make the Series* in the inspector, for a design whose texts say `{Name}`, *On the pieces found* lays each line onto a piece of its own, in the order that a reader goes: rows from the top, each from the left. Each copy sits in the middle of its piece, turned as the piece lies, a quarter more where its long side then runs along that of the piece, upright on a round slice, and smaller where the piece is smaller, 2 mm from its edge; never larger. It is one step, which undo takes back. Names left over are said, and pieces left over stay empty; specks smaller than a square centimetre don't count as pieces. The option is greyed out until a photo of the bed has found the material.

The thickness comes from the red dot, as in xTool Studio ([decision 0253](decisions/0253-promptline-moves-the-x1-to-measure-where-the-user-clicks.md)): *Measure Thickness*, then a click on the material in the picture, away from its edges; Escape or *Cancel* gives the click up. After the message box of the system asks, the bed goes down, the dot measures a block of the X1 as its reference, and the head moves the dot to the point. Where the material lies far below the dot, the head goes home, the bed rises, and the dot measures again. Then the head goes home, a risen bed goes back down, and the field of the sheet takes the thickness. Points the dot can't reach and an open lid are refused before anything moves. The protocol follows xTool Studio and hasn't been checked on an X1 yet; the sheet says so.

*Photo with Thickness* does the photo and the measurement in one go, as xTool Studio's smart measurement.

- **Order.** The overview camera takes the photo, and Promptline finds the largest piece on it. The same message box of the system asks; then the red dot measures at the point deepest inside that piece that the dot reaches. The same raw photo is made straight again for the thickness measured, without a second shot, and the photo, the zone and the thickness go into the field.
- **Nothing measured.** Where no piece is found, the user declines, or the dot fails, the photo stays, straight for the thickness of the field, and the sheet says why.
- **The chat.** `capture_bed` with `measure: true` does the same, after the same message box.
- **Not yet tested** on an X1, as the measurement itself.

*Detail Photo (Close Camera)* joins photos of the close camera into one sharp photo of an area.

- **The area.** The selection's box, else the largest piece of the zone, else the whole bed. A selection beyond the bed is refused.
- **Order.** The message box of the system asks first, with how many stops and about how long: some 6 s a stop, 1 to 2 minutes for the whole bed. With the lid closed and the fill light on, the head stops in rows over the area, each row the other way. At each stop the close camera takes its 150 × 130 mm, made straight as a single photo of it, and lays it where the head was, at least 20 mm over the next, the seam blended across.
- **While it runs.** The sheet shows how many photos are done, and a button that cancels after the photo of the moment. At the end, on a cancel or an error, the head goes home and the light goes back.
- **The result.** The detail photo replaces the photo of the bed, camera near, with the material and the zone found on it, as one step. It comes at 8 px/mm; an area of more than 8 million pixels comes at less, about 6.4 px/mm for the whole bed.
- **The chat.** `capture_detail_photo`, with an area or without, after the same message box.
- **Not yet tested** on an X1.

The photo lies where xTool Studio puts its own. xTool Studio's canvas of the X1 is the frame of the overview camera, 782 × 360 mm with the photo from its corner, and the laser's origin lies in it at 92 mm across and 13 mm down, its co2Origin; so the photo lies 92 mm left of and 13 mm above the artboard, and *Open in xTool Studio* moves the objects back by as much, or by where the document's photo lies, so that they lie on the same material there. The photo is made straight for the top of the material: the red dot counts from a zero at the depth of 34.5 mm in the camera's frame, just below its calibration board, as xTool Studio's thick_offset says, and the honeycomb's top lies 56 mm above it, where xTool Studio measures 3 mm plywood at 59 mm. Promptline's thickness counts from the honeycomb, 3 mm for that plywood; material that the dot finds lower lies without the honeycomb, and the photo is then made straight where the dot found it. On xTool Studio's own photo of the bed, Promptline's straight photo of the same picture matches xTool Studio's to a few tenths of a millimetre in depth. The test cross corrects both numbers for an X1 that differs.

## C1

The C1 speaks Connect over HTTPS on port 23333, which takes JSON as well as the binary messages of xTool Studio. The sheet *xTool devices* switches to it, and the chat fetches its scan with `fetch_c1_scan`.

- **Finding and pairing.** The window finds the C1 by mDNS, with a question for the service `_ucp._tcp.local`, or at its IP address. The pairing waits for the button of the C1.
- **The certificate.** It is of Let's Encrypt for `<serial>.xtooldevice.com`. The pairing checks that it names the serial number that the C1 gives and pins that name ([decision 0243](decisions/0243-promptline-trusts-the-c1-by-the-name-in-its-certificate.md)); the keychain of the system seals the token of the pairing.
- **The last scan.** The fixed line scanner sees the mat as the rollers pull it through, so a new scan feeds the mat. Promptline asks the scanner only for its last result, a JPEG at 300 dpi, and downloads it.
- **The calibration.** The C1 keeps a matrix from its frame in mm to the pixels of a raw scan at 600 dpi, mirrored, and where it found a square at the top right of the mat. Promptline reads it from the store of the configuration, as xTool Studio does, since the store of calibrations answers "no plan registered".
- **The mat.** Its corner lies 1.03 mm right of and 2.52 mm below that square. Each pixel of the mat, 8 per mm, is read where the matrix puts it, and each column of the sensor is evened out against its neighbours, which takes out the fine stripes of the scan. On a C1, this lay within 0.3 mm of the picture that xTool Studio made from the same scan.
- **On the artboard.** The scan covers the 12-inch mat, 304.8 × 304.8 mm, or 609.6 mm where the raw scan is that long. It lies under the drawing as the photo of the X1 does.
- **The material.** It is found as on a photo of the X1, once the bare mat is left out by its colour: the colour beside the white lines of its grid, which show only where nothing covers them. Material of the mat's own colour isn't found; the chat then sets its zone with `set_material_zone`.

## What the first tests decide

- Whether the X1 answers the measurement by the red dot as xTool Studio expects, and how far its distance lies from the thickness.
- Whether the head stops where the detail photo asks, and how well the photos of the close camera meet at their seams.
- Whether the mat lies in the same place in each scan of the C1: one scan has been compared with xTool Studio so far, with a card on it, and none of a mat of 24 inches.
- Whether the last scan stays on each device after a restart.
