### Added

- **QR codes, DataMatrix and barcodes.** QR Code … and Barcode … in the + menu open a sheet with a live preview: a QR code of a text or a web address, a Wi-Fi network or a contact card, a DataMatrix, a Code 128 or an EAN-13 with its digits beneath, in a size in mm, with its quiet zone, its correction, and inverted for slate or anodised aluminium. Each is one clean filled path whose dark modules are merged into few closed outlines, so the laser leaves no seams; a double click opens the sheet again, and the chat makes and changes codes with `add_code`.

- **Rubber stamps.** As Stamp … in the context menu turns the selected design into a rubber stamp in one step: the design mirrored so that it prints the right way round, raised inside a frame at a margin whose rest is engraved away, and the frame cut, with a small notch at the top that shows which way the handle goes. The canvas shows the stamp while you set the margin, the drawing takes Stamp rubber with starting laser values, which the library gets where it has no rubber, and the chat makes stamps with `make_stamp`.

### Changed

- **The chat's `add_qr_code` is now `add_code`**, which makes every kind of code and changes one that is there.
