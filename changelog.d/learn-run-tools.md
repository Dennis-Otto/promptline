### Bug fixes

- **The agent's batches keep their work.** Many calls of the agent in one go no longer lose everything over a preview that came late: the run goes on and names the call that failed. A layer that the agent empties on the way stays until the end of the run, so a later call can still put things on it. Layers are found by their names too, and a wrong layer or material names those there are.
