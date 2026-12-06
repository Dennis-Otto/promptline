### Bug fixes

- **Tests close at once:** a run of the app by a test or a script that sets `PROMPTLINE_DISCARD_ON_CLOSE=1` closes its window without asking whether to save the changes, so that no question stays open on the screen and waits for an answer that never comes.
