# Notes of this project for coding agents

Promptline: Desktop app for the xTool X1 laser, the O1 printer and the C1 cutter: an AI-first vector editor whose chat with Claude Code or Codex draws parametric designs in mm, checks them for the machine, builds them in 3D and opens them in xTool Studio with the settings of each layer, on Windows, macOS and Linux.

This file belongs to the project: the blueprint wrote it once, and its updates leave it alone. It adds to `AGENTS.md` what a coding agent needs to know about this project alone, such as its architecture, the commands of its own checks and what to watch for in its tests.

## Where things are

- The app is in `src/`: the main process in `src/main/`, the preload script in `src/preload/index.cts`, the page in `src/renderer/`, and code for all of them in `src/shared/`; its metadata and version are in `package.json`, and how electron-builder packages its installers is in `electron-builder.yml`. `npm start` runs it, `node scripts/e2e-app.mjs` starts it as the step *App* does, and `bash scripts/build-installers.sh` builds the installers of the system that runs it, as `docs/releases.md` describes.
- `README.md` documents installation, configuration and use, `docs/` holds the pages of the website, and `CHANGELOG.md` lists the changes of every release.
- The tests are in `test/`; `scripts/check.sh` runs every check.
- The sample project, the kit of an astronomical clock whose wheels mesh, is drawn by `drawSample` in `src/main/sample.ts` with the same tool calls that an agent makes; its test asks that the check of the machine finds nothing in it.
- The pictures of the README and the website come from the app itself: `bash scripts/screenshots.sh` builds it in the container of `test/pictures/Dockerfile` and runs `test/pictures/pictures.mjs`, whose chat starts `test/pictures/demo-agent.mjs` in place of Claude Code; that stand-in draws with the real tools over the MCP server and waits for the photo of each step, so that the GIFs come out the same each time and the screenshot bot only proposes pictures that changed. A new picture is a scene of the stand-in and a step of `pictures.mjs`, named in the README with its `.dark` twin.
