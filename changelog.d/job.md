### Features

- **Time of the job and cut order:** with nothing selected the inspector says how long the laser runs the design ("Laufzeit"), from the power, speed and passes of each layer, engraved areas line by line and the moves between the objects. "Schnittreihenfolge optimieren" puts each cutting layer in a better order: the holes of a part before the part, which would fall and shift once cut free, and from each to the nearest next. The agent gets the time with check_document and orders the cuts with order_cuts.
