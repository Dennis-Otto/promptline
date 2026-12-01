# Everything in Promptline is parametric

- Status: accepted
- Date: 2026-11-30

## Context

Promptline makes parts for a laser, a printer and a cutter, where sizes belong together: a box whose fingers follow the thickness of its material, a lid that follows the box, holes that follow the screws, every cut that follows the kerf of the machine. A drawing program of fixed numbers makes the user, or the agent, change each of them by hand when one changes, and gets one of them wrong. Programs of CAD keep these relations instead: in named parameters, in formulas, and in geometric constraints that a solver keeps true. The maintainer wants all of it: every size set and steered by parameters, by hand and by the agent.

## Options

1. Fixed numbers, as in a drawing program, with parametric shapes, such as a polygon of n sides, that become plain paths once drawn.
2. Parameters and formulas: named parameters of the document, a formula in every field of a number, and shapes that keep the parameters they come from.
3. Option 2, and geometric constraints that a solver keeps true, with a tree of the features that records what each object comes from, as in a program of CAD.

## Decision

Option 3, built in two steps, each of them useful on its own.

- **Parameters and formulas first.** The document gets named parameters with a value, a unit and a description. Every field of a number takes a formula, such as `=width/2 - kerf`, which Promptline evaluates itself, without `eval`. An object keeps its formulas, and a change of a parameter recomputes every object that depends on it, in the order of their dependencies, as one step of the history. A formula that refers to itself, directly or through others, is refused with the chain that makes the loop.
- **Parametric shapes** keep the parameters they come from, such as the sides of a polygon, the points of a star, or the sizes, the thickness and the kerf of a box with finger joints, and are drawn from them again after each change.
- **Constraints next.** Coincident, horizontal, vertical, parallel, perpendicular, equal, tangent, distance, angle, symmetric and fixed, kept true by a proven solver of geometric constraints, compiled to WebAssembly. The candidates are PlaneGCS of FreeCAD (`@salusoft89/planegcs`, LGPL-2.0-or-later) and the solver of SolveSpace (GPL-3.0); both are compatible with the AGPL of Promptline, and the milestone of the constraints chooses between them by tests. The canvas shows the degrees of freedom that are left, and a conflict names the constraints that contradict each other.
- **Agents** read and change all of it over MCP, as [decision 0005](0005-one-mcp-server-is-the-only-way-to-change-a-document.md) decides: they set parameters and write formulas and constraints instead of numbers, so that a request such as "make it for 4 mm plywood" changes one parameter.

Option 1 leaves the relations in the head of the user. Option 2 alone can't keep relations between shapes, such as a hole that stays in the middle of a side, which constraints keep.

## Consequences

The document model gets parameters, formulas on the fields of objects, and later constraints and the tree of features, each a new version of the format with the migration of older files; every operation of [decision 0006](0006-every-change-is-an-operation.md) stays the only way to change them, so that undo, the history and the agents work as before. The inspector shows a formula and its value, and the project file keeps both. The fabrication export writes the computed geometry, so that xTool Studio gets plain paths. Two milestones follow: *Parametric design* with parameters, formulas and parametric shapes, and the constraints with their solver.

## Update 2026-12-01: the solver

The constraints use PlaneGCS (`@salusoft89/planegcs`), whose tests on the sides of paths pass and whose license, LGPL-2.0-or-later, the dependency review now allows; the solver of SolveSpace was not needed. The first constraints keep the sides of one path: horizontal, vertical, a length, and parallel, perpendicular, at an angle to or equal in length to another side of the path, in the inspector of the points and with `constrain_side` over MCP. Each side keeps one direction and one size, so that a new constraint takes the place of the old one of its sort. Constraints between objects, tangents, the degrees of freedom on the canvas and the tree of the features come later.

## Update 2026-12-01: relations between objects

The first relation between objects is the side that an object follows: it keeps its centre on a side of another path, at a share of its length and at a distance across it, positive inside a path drawn clockwise, and, where asked, at an angle to it that it keeps when the side turns. Promptline moves the follower in the same step of the history as the change of the path, so that undo takes both back, and a follower of a follower moves too, for a few rounds, so that a ring of them stops. The inspector, a click on a side from the canvas and `follow_side` over MCP set it, and the canvas marks where the follower keeps its centre. It is a relation, not a constraint of the solver: the path never moves for its follower. Constraints that the solver keeps between the points of several objects come later.
