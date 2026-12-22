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
| A key of a provider of pictures leaks from the data of the app | The keychain of the system seals it; the file holds only what it sealed, and the page never gets it back; it goes only to its own provider over HTTPS, OpenAI's to api.openai.com, Google's to generativelanguage.googleapis.com and OpenRouter's to openrouter.ai |
| Another program takes the key of the sign-in at OpenRouter | Promptline listens for the browser's callback only during a sign-in, at most ten minutes, only on 127.0.0.1 and ::1 at a port that the system chose, and takes one callback with the state that it sent; the code of the callback gives a key only with the verifier that Promptline alone knows (PKCE with S256), and the page of the browser shows no key ([decision 0663](decisions/0663-pictures-of-openrouter-come-by-a-sign-in-in-the-browser.md)) |
| Pictures of a key cost more than the user wants | The chat shows what a job will cost and what it cost; a budget of the month in the settings stops new jobs once it is reached ([decision 0659](decisions/0659-pictures-of-a-key-show-what-they-cost-and-a-budget-limits-them.md)) |
| A model of depth maps that isn't the one runs in the app | Promptline downloads Depth Anything V2 Small only when the user makes the first depth map, from a pinned revision on huggingface.co, and keeps it only where its SHA-256 is the one that `src/main/depth-model.ts` names; it runs in WebAssembly in a worker of the sandboxed page |
| A model of 3D of pictures that isn't the one runs in the app | Promptline downloads TripoSR only when the user makes the first model of a picture, from a pinned revision on huggingface.co, writes each file beside its place until it is whole, keeps it only where its SHA-256 is the one that `src/main/image3d-model.ts` names, and serves the page's worker only the files that it checked, under `app://bundle/models/`; ISNet, which cuts the subject out of a photo first, comes the same way from a release of rembg on github.com, only with the first picture whose background isn't clear, or the first background that the user or the agent has cut away from a photo, such as with `remove_background`, a sticker or a silhouette; the contour style of Informative Drawings, which draws a picture as lines, the same way from a pinned revision on huggingface.co, only with the first line drawing; SlimSAM, which cuts out the object at a point, the same way from a pinned revision on huggingface.co, only with the first object cut out; the language data of Tesseract, which read the text of a picture, the same way from a pinned version of their packages on npm through cdn.jsdelivr.net, only with the first text read, and the worker and the core of Tesseract.js from the app's own files, never from a CDN |
| A picture goes online without the user's will | A model of a picture is made here unless the user asked for one online and gave a key of fal.ai; the key goes only to fal.ai's queue over HTTPS, the app follows no address of fal.ai's answer outside its queue and its store, fetches the model without the key and takes only a GLB of at most 100 MB |
| A package that it depends on runs code as it installs | Every install is `npm ci --ignore-scripts`; only the install script of Electron runs, on purpose, and checks its binary against the locked checksums |

## Design principles

- **Least privilege:** a page reaches only the calls of `window.app`, not Node; the agents of the chat get only Promptline's tools, without a shell; the X1 gets only the calls of its camera, its light and its red dot, the C1 only those that read; and the app grants a page no permission.
- **Fail-safe defaults:** the page for phones is off until the user turns it on, an MCP client needs a token that the user allows, a device whose certificate changed must be paired again, and the model of depth maps or an update whose checksum differs is refused.
- **Complete mediation:** the main process checks every call of a page, the MCP server the token and the arguments of every call, and the phone server the address, the Host and the key of every request.
- **Separation of privilege:** before the X1 moves its head, a window of its own asks, whose answer the page can neither see nor give.
- **Economy of mechanism:** one MCP server is the only way to change a document, for the chat and for any other client ([decision 0005](decisions/0005-one-mcp-server-is-the-only-way-to-change-a-document.md)).
- **Open design:** the code and this page are public; the protection relies on keys that the app makes for each user, not on secrets of the code.

## Common weaknesses

How the app counters the weaknesses of the [CWE Top 25](https://cwe.mitre.org/top25/) that matter for it:

| Weakness | Countermeasure |
| --- | --- |
| Cross-site scripting (CWE-79) | Text from a project, a chat, a file or a device is escaped before it becomes HTML, and every page runs under a Content Security Policy without inline script |
| Path traversal (CWE-22) | `app://bundle/` serves only the files of `dist/renderer`, which a property test checks for any address; the phone loads pictures and files by keys, never by paths; of the paths that the chat of a project names, as one from someone else, the app reads only those in the folders that it keeps for the chat |
| OS command injection (CWE-78) | The agents start with flags and paths that the app makes, and the text of the user goes to them on stdin, never on the command line |
| Cross-site request forgery (CWE-352) | The phone's key is in a cookie with `SameSite=Strict`, and the phone and MCP servers answer only requests whose Host names this computer, by an address or as localhost |
| Missing authentication (CWE-306) | Every request of a phone and of an MCP client needs its key or its token, of which the app keeps only a hash and compares it in constant time |
| Improper input validation (CWE-20) | The arguments of every tool are checked against its schema, and every call of a page before the main process acts on it |
| Hard-coded credentials (CWE-798) | The code holds no key; the keys of the user are sealed by the system keychain, and the secret scan checks every pull request |
| Brute force of a code (CWE-307) | A pairing code works for 10 minutes, and five wrong codes end it |

## Residual risks

- The app is as safe as Electron and its Chromium, which Renovate keeps current, and as the code of its main process; until its installers are signed, a user can't tell them from those of someone else without `gh attestation verify`, and macOS installs no update.
- The page for phones speaks plain HTTP in the home network, as [docs/phone.md](phone.md#safety) says: whoever can read the traffic of that network sees the chat and the drawing and could take the key of a phone. It is off until the user turns it on and answers only private addresses.
