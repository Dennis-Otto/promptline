# Notes of this project for coding agents

Promptline: An AI-first vector editor whose chat with Claude Code or Codex draws on the canvas, for graphics that a laser, a printer or a cutter makes.

This file belongs to the project: the blueprint wrote it once, and its updates leave it alone. It adds to `AGENTS.md` what a coding agent needs to know about this project alone, such as its architecture, the commands of its own checks and what to watch for in its tests.

## Where things are

- The app is in `src/`: the main process in `src/main/`, the preload script in `src/preload/index.cts`, the page in `src/renderer/`, and code for all of them in `src/shared/`; its metadata and version are in `package.json`, and how electron-builder packages its installers is in `electron-builder.yml`. `npm start` runs it, `node scripts/e2e-app.mjs` starts it as the step *App* does, and `bash scripts/build-installers.sh` builds the installers of the system that runs it, as `docs/releases.md` describes.
- `README.md` documents installation, configuration and use, `docs/` holds the pages of the website, and `CHANGELOG.md` lists the changes of every release.
- The tests are in `test/`; `scripts/check.sh` runs every check.
