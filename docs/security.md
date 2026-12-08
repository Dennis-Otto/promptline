# Security design

<!-- The blueprint wrote this page once; from now on it belongs to the project. Keep it true to the software: what it protects, what it trusts, the threats and how the code counters them, and what remains. -->

What Promptline protects, what it trusts and which risks remain. [SECURITY.md](https://github.com/Dennis-Otto/promptline/blob/main/SECURITY.md) says how to report a vulnerability and how to verify a release, and argues why the repository and its releases are safe.

## What you can expect

- Every page runs in the sandbox of Chromium, with context isolation and without Node: it reaches the system only through the calls of `window.app` that the preload script gives it, which the step *App* of `scripts/check.sh` checks.
- The pages come from `app://bundle/` only, which serves the files of `dist/renderer` and nothing else, under a Content Security Policy without inline script; a page can't navigate elsewhere, open a window or get a permission.
- The main process checks every value of a call of the page before it acts on it.
- An installed app updates only from the releases of this repository, to an installer whose sha512 the release names.
- Errors stay on your computer. *Report a Problem…* keeps the last 20 errors of the app in `problems.json` in its data, with no paths but the names of its own code files, no names of your files, no email or IP addresses and no serial numbers or keys, and shows the report before you copy it; the page of a new issue on GitHub opens empty, and nothing is sent by itself.

## Trust boundaries

1. **Page → main process.** Every call of `window.app` and its arguments are untrusted input, as is everything that a page loads or shows.
2. **App → system.** Only the main process reaches files, the network and the system, for what its code names.
3. **Release → installed app.** electron-updater installs only what the latest release of this repository names, by its sha512.

## Threats and countermeasures

| Threat | Countermeasure |
| --- | --- |
| A flaw of a page reaches the files of its user | Every page runs sandboxed, isolated and without Node; the step *App* fails when a page reaches `require` or `process` |
| A page makes the X1 move its head or fire its laser | The main process sends the X1 only the calls of its camera, its light and its red dot; it has no call that fires the laser or starts a job, and before each measurement of the red dot or detail photo, which move the head, it asks in a window of its own: sandboxed, its preload giving only the question and the answer, and the main process taking the answer only from that window, so the page can neither see nor answer it ([decision 0306](decisions/0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md)) |
| A page makes the C1 pull the mat through or cut | The main process asks the C1 only for its last scan, its calibration and its kind; it has no call that starts a scan, a feed or a job |
| Another device in the network poses as the C1 | Its certificate must name the serial number that the C1 gives at the pairing, as every later connection must ([decision 0243](decisions/0243-promptline-trusts-the-c1-by-the-name-in-its-certificate.md)); the keychain seals the token |
| A page navigates to a site of an attacker or opens one | `src/main/app.ts` blocks every navigation away from `app://bundle/` and every new window |
| A page reaches the camera, the microphone or the location | The app grants no permission |
| A tampered update reaches the installed app | It updates only to an installer that `latest*.yml` of the latest release names by its sha512 |
| Another program on this computer calls the MCP server | Each client needs a token of its own that the user allows in the settings; the app keeps only its SHA-256 hash, and a revoked token gets 401 |
| A key of a provider of pictures leaks from the data of the app | The keychain of the system seals it; the file holds only what it sealed, and the page never gets it back |
| A model of depth maps that isn't the one runs in the app | Promptline downloads Depth Anything V2 Small only when the user makes the first depth map, from a pinned revision on huggingface.co, and keeps it only where its SHA-256 is the one that `src/main/depth-model.ts` names; it runs in WebAssembly in a worker of the sandboxed page |
| A package that it depends on runs code as it installs | Every install is `npm ci --ignore-scripts`; only the install script of Electron runs, on purpose, and checks its binary against the locked checksums |

## Residual risks

- The app is as safe as Electron and its Chromium, which Renovate keeps current, and as the code of its main process; until its installers are signed, a user can't tell them from those of someone else without `gh attestation verify`, and macOS installs no update.
