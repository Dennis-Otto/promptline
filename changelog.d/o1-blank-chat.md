### Features

- **The chat traces blanks too.** `trace_blank` traces a blank on the scan of the O1's board or the C1's mat, at a point in mm or every blank, and returns its outline, its lines, arcs and curves and how far its rim lies from it in mm. `fetch_o1_scan` tells the same of each blank. `put_picture_on_part` and `make_jig` refuse an outline drawn by hand on a scan and name `trace_blank`.
