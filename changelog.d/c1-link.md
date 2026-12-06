### Features

- The C1 Color Cutter links to Promptline: the sheet xTool devices finds it in the network, pairs it by its button and fetches its last scan of the mat, which lies under the drawing in mm, made straight by the calibration that the C1 keeps. Promptline starts no scan, as a scan pulls the mat through.
- The chat fetches that scan with fetch_c1_scan, looks at it and places the parts on the material that lies on the mat; read_bed says whether a C1 is paired.
