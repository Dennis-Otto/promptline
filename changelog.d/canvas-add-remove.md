### Performance

- **Adding and removing parts in a large drawing is quicker.** In a drawing of 10,000 paths and 45 pictures, a part that you or an agent adds or removes shows after about 0.2 to 0.3 seconds instead of 0.3 to 0.5, and the window's longest pause during it drops from about 0.28 to 0.18 seconds: the canvas now draws anew only where the part comes or goes, as it already did for a move, instead of drawing the whole drawing again. In a drawing of 2,000 paths it shows after about 0.06 seconds instead of 0.1, without a pause. Everything looks as it did.
