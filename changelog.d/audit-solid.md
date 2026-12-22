### Bug fixes

- An axle through two walls turns with one hinge on either wall. Before, the check missed a joint at the other wall and called its hole loose, and every view and guide in 3D waited for it.

### Performance

- Promptline no longer stands still for seconds before it shows a large kit in 3D or draws its assembly guide. It looked at the shape of the same wheel again for every point of every hole: at 150 parts it took over 4 seconds, now a tenth of a second.
