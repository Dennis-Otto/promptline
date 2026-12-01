### Features

- Parameters, as decision 0040 decides: below the artboard, the inspector lists named parameters, each a number or a formula of others, with its value, and adds and removes them. Every field of a number in the inspector takes a formula with =, such as =width/2 - kerf: the object keeps the formula, the field shows it, and a change of a parameter computes every field that names it again, as one step that undo takes back. A plain number takes the place of a formula. A loop among the parameters is refused with its chain.
- The chat sets parameters with `set_parameter`, and formulas of fields with `update_object`, so that a request such as "make it for 4 mm plywood" changes one parameter.
