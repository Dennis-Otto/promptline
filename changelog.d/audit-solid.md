### Bug fixes

- An axle through two walls turns with one hinge on either wall. Before, the check missed a joint at the other wall and called its hole loose, and every view and guide in 3D waited for it.
- Papercraft makes the paper round a large design again: with some tens of thousands of points it said "Maximum call stack size exceeded".

### Performance

- Promptline no longer stands still for seconds before it shows a large kit in 3D or draws its assembly guide. It looked at the shape of the same wheel again for every point of every hole: at 150 parts it took over 4 seconds, now a tenth of a second.
- An animation of the assembly of a large kit no longer holds the window for ten seconds and more: a kit of 150 parts takes one second, and the pictures of the steps of an assembly guide take a quarter of their time.
- The paper round a design in 3D comes at once: the window stood still for 7 seconds with 20 round parts, and for 15 seconds with 100.
