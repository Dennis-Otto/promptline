### Features

- **Pin a point:** in point editing, *Pin* holds the selected point where it is, an end of an open part too, and the other points move around it to keep every constraint; with a pin, the degrees of freedom count the place of the path too. The chat pins with `constrain_side` and the kind `pin`.
- **Constraints that hold:** a solution in which a constraint doesn't hold, as the solver gives one where both points of a side are held, counts as a contradiction instead of a step.
