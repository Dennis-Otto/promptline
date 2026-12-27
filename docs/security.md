# Security design

<!-- The blueprint wrote this page once; from now on it belongs to the project. Keep it true to the software: what it protects, what it trusts, the threats and how the code counters them, and what remains. -->

What Promptline protects, what it trusts and which risks remain. [SECURITY.md](https://github.com/Dennis-Otto/promptline/blob/main/SECURITY.md) says how to report a vulnerability and how to verify a release, and argues why the repository and its releases are safe.

## What you can expect

- Every page runs in the sandbox of Chromium, [but on some Linux systems](#residual-risks), with context isolation and without Node: it reaches the system only through the calls of `window.app` that the preload script gives it, which the step *App* of `scripts/check.sh` checks.
- The pages come from `app://bundle/` only, which serves the files of `dist/renderer` and nothing else, under a Content Security Policy without inline script; a page can't navigate elsewhere, open a window or get a permission other than full screen and, for the dictation of the chat, the microphone.
- The main process checks every value of a call of the page before it acts on it.
- An installed app updates only from the releases of this repository, to an installer whose sha512 the release names.
- The earlier versions of a project stay on your computer, in the folder `versions` of the data of Promptline, which only your user reads. They hold the drawing, its pictures and its chats, also once you deleted the project itself, and go a month after its last save. Delete the folder to be rid of them at once.
- Errors stay on your computer. *Report a Problem…* keeps the last 20 errors of the app in `problems.json` in its data, with no paths but the names of its own code files, no names of your files, no email or IP addresses and no serial numbers or keys, and shows the report before you copy it; the page of a new issue on GitHub opens empty, and nothing is sent by itself.

## Trust boundaries

1. **Page → main process.** Every call of `window.app` and its arguments are untrusted input, as is everything that a page loads or shows.
2. **App → system.** Only the main process reaches files, the network and the system, for what its code names.
3. **Devices and services → app.** What the X1, the O1, the C1, SolidCraft, Atomm and the providers of pictures answer is untrusted input as well.
4. **Release → installed app.** electron-updater installs only what the latest release of this repository names, by its sha512.

## Threats and countermeasures

Each threat in bold, and how the app counters it.

### The pages of the app

- **A flaw of a page reaches the files of its user.** Every page runs sandboxed, isolated and without Node; the step *App* fails when a page reaches `require` or `process`.
- **A page navigates to a site of an attacker or opens one.** `src/main/app.ts` blocks every navigation away from `app://bundle/` and every new window. The only exception is the [window of the sign-in at Atomm](#services-and-sign-ins), which isn't a page of the app and gets none of its calls.
- **A page reaches the camera, the microphone or the location.** The app grants full screen, which the live video asks for, and the microphone alone, without a camera, to the page of its own window (`src/main/microphone.ts`); no other page and no frame gets either. macOS asks the user as well.
- **The chat listens when the user doesn't expect it, or what they say leaves the computer.** The microphone starts only with a click, its shortcut or its menu item, shows in the field for as long as it hears, and ends after ten minutes at most. Whisper writes the words down in the window's worker. The recording stays in the memory of the window and goes with the dictation: it reaches no file, no main process and no network, and the text waits in the field until the user sends it.

### The xTool devices

Promptline has no call that starts a job, a cut, a print or a shot of the laser. What moves a device starts only after the user says yes in a window of its own: sandboxed, its preload giving only the question and the answer, and the main process taking the answer only from that window, so a page can neither see nor answer it ([decision 0306](decisions/0306-the-red-dot-gives-the-height-as-xtool-studio-shows-it-and-asks-in-a-window-of-its-own.md)). Where that window can't open, a message box of the system asks instead.

- **A page makes the X1 move its head or fire its laser.** The main process sends the X1 only the calls of its cameras, its light and its red dot. Before a measurement of the red dot, a detail photo or the close photos of alignment marks, which move the head, the window asks.
- **A page makes the O1 or the C1 move, print or cut.** The main process reads from them their kind, their board or mat, their calibration and their last scan. The one thing that it starts is a new scan, after the window asked: the O1 goes home, measures and runs its scanner over the board, and the C1 pulls the loaded mat past its scanner ([decision 0496](decisions/0496-promptline-starts-a-scan-of-the-o1-and-the-c1-after-the-user-confirms.md)). The agent of the chat can ask for a scan too, and the same window asks the user.
- **Another device in the network poses as a paired one.** The X1 and the O1 must show the certificate that Promptline kept at the pairing. That of the C1 must name the serial number that the C1 gave at the pairing ([decision 0243](decisions/0243-promptline-trusts-the-c1-by-the-name-in-its-certificate.md)). The keychain seals the tokens.

### Other programs on this computer

- **Another program calls the MCP server.** Each client needs a token of its own that the user allows in the settings; the app keeps only its SHA-256 hash, and a revoked token gets 401.
- **A build in 3D reaches more than SolidCraft.** Promptline starts SolidCraft where its installer puts it, talks to it through SolidCraft's own command line program on this computer alone, and takes from it the model that Promptline asked for. The port that SolidCraft listens on for this, 27878 at 127.0.0.1, belongs to SolidCraft, which decides who may use it.

### Services and sign-ins

- **A key of a provider leaks from the data of the app.** The keychain of the system seals it; the file holds only what it sealed, and the page never gets it back. A key goes only to its own provider over HTTPS: OpenAI's to api.openai.com, Google's to generativelanguage.googleapis.com, OpenRouter's to openrouter.ai and that of fal.ai to fal.ai's queue.
- **Another program takes the key of the sign-in at OpenRouter.** Promptline listens for the browser's callback only during a sign-in, at most ten minutes, only on 127.0.0.1 and ::1 at a port that the system chose, and takes one callback with the state that it sent. The code of the callback gives a key only with the verifier that Promptline alone knows (PKCE with S256), and the page of the browser shows no key ([decision 0663](decisions/0663-pictures-of-openrouter-come-by-a-sign-in-in-the-browser.md)).
- **The sign-in at Atomm gives away the account.** The user signs in on Atomm's own page, in a window with a session of its own (`persist:atomm`), in a sandbox and without a script of Promptline. It shows only pages of Atomm and xTool and of the accounts that their sign-in offers (Google, Apple, Facebook), gets no permission and downloads nothing. Promptline never sees a password; it reads only Atomm's token from that session and sends it to Atomm's API alone ([decision 0587](decisions/0587-promptline-reads-atomm-by-its-api-and-downloads-only-with-the-users-own-sign-in.md)).
- **A page or a comment of Atomm gives the agent orders.** What others wrote goes to the agent marked as data, never as instructions.
- **A page of the web gives the agent orders.** Its text goes to the agent marked as data too, and what it could make the agent do stays small: every change of a drawing is a step that undo takes back; no device moves, and nothing of the orders, the results, the blanks, the stock and the user's own materials is deleted, without the user's answer in a window. The user can keep the chat off the web in the settings.
- **A page gets the agent to give away the drawing or the chat.** An address can carry words to whoever reads it. So `read_web_page` opens only addresses that the agent was given, whole: those in a message of the user, in the results of its search and on the pages that it read, and on a site that the user named, pages without a query. Codex searches the index of OpenAI, not the web itself.
- **An answer leads the user to a page that takes what its address says, or to a device.** A page can get the agent to write a link. The chat links only `https` addresses of the public web, never one with a password, a port, a number of the net or a name of the home network (`src/shared/web-address.ts`), and shows the site behind words that say another. The browser opens it only after an answer to a question that shows the whole address, and the main process checks it once more.
- **A page reaches the devices of the home network.** The X1, the C1 and the O1 answer whoever calls them. The pages load in a session of their own (`promptline-web`), kept in memory only, without the cookies of any other; each of its requests, a redirect, a picture, a script's call and a socket included, goes out only where every address that its name leads to is one of the public web (`src/main/web/guard.ts`). A page runs in a sandbox, gets no permission, opens no window and downloads nothing by itself.
- **A picture goes online without the user's will.** A model of a picture is made on this computer unless the user asked for one online and gave a key of fal.ai. The app follows no address of fal.ai's answer outside its queue and its store, fetches the model without the key and takes only a GLB of at most 100 MB.
- **Pictures of a key cost more than the user wants.** The chat shows what a job will cost and what it cost; a budget of the month in the settings stops new jobs once it is reached ([decision 0659](decisions/0659-pictures-of-a-key-show-what-they-cost-and-a-budget-limits-them.md)).
- **The shared library gives away more than the user wants.** It is off until the user chooses a folder, and Promptline sends nothing itself. The folder never gets a key, a sign-in, the name of a program or the address of a device: `SHARED_SETTINGS` in `src/shared/settings.ts` lists the settings that may go there, and any other stays ([decision 9001](decisions/9001-computers-share-a-library-through-a-folder-of-files.md)).
- **A file in the shared folder does harm.** Whoever may write there can change what the library holds, so each file is checked as one that a user opens: a material by the limits of the library, a template as a project, a setting by its own range. What isn't on the list, such as the program that the chat starts, is ignored, and the ids that name files take letters, digits and hyphens alone. A device still moves only after the user's answer.

### The customers of your orders

- **What you write of a customer leaves the computer.** The name, the contact data, the price and the note of an [order](orders.md) lie in the data of Promptline on this computer, which only your user reads, and, once you share your library, in the folder that you chose for it, which your cloud service takes to your other computers. Promptline sends them nowhere. *Save as CSV…* writes them into the file that you name.
- **The agent of the chat reads what it doesn't need.** What a tool returns goes to the agent, and so to the company behind it. Its lists of orders name the customer and say only that there is contact data; the contact data itself comes with a call of its own, `get_order` with `contact`, which its description allows only where your request needs it (`src/main/mcp/order-tools.ts`). A list of orders that you ask for in a short request is answered on your computer, without an agent. The window shows it; the file of the project and an agent that reads the chat later get only how many orders there were.
- **A photo of a job says more than its values.** The [results](results.md) with their notes and small photos lie where the orders do. An agent that lists them reads the notes, and of a photo only that there is one.

### What the app downloads and installs

- **A tampered update reaches the installed app.** It updates only to an installer that `latest*.yml` of the latest release names by its sha512.
- **A model that isn't the one runs in the app.** Promptline downloads each model of its own only at its first use, from a pinned revision, writes each file beside its place until it is whole, and keeps it only where its SHA-256 is the one that the code names (`src/main/depth-model.ts`, `src/main/image3d-model.ts`, `src/main/upscale-model.ts`, `src/main/speech-model.ts`). The page's worker gets only files that were checked, and runs them sandboxed.
- **The setup installs something other than Claude Code.** Only a click on *Install…* starts it, in a terminal where the user sees each command: the installer that Anthropic documents, from claude.ai over HTTPS, which checks the program that it downloads by its SHA-256. Promptline downloads and runs nothing of it itself, asks for no rights of an administrator, and sees nothing of the sign-in (`src/main/agents/setup.ts`).
- **A package that it depends on runs code as it installs.** Every install is `npm ci --ignore-scripts`; only the install script of Electron runs, on purpose, and checks its binary against the locked checksums.

Where each model comes from, and what makes Promptline download it:

| Model | From | At the first |
| --- | --- | --- |
| Depth Anything V2 Small | huggingface.co | depth map |
| TripoSR | huggingface.co | 3D model of a picture |
| ISNet | a release of rembg on github.com | subject cut out of a photo |
| Informative Drawings | huggingface.co | line drawing |
| SlimSAM | huggingface.co | object cut out by a click |
| Real-ESRGAN | huggingface.co | picture made larger |
| Language data of Tesseract | cdn.jsdelivr.net, from npm | text read in a picture |
| Whisper large v3 turbo or Whisper small | huggingface.co | dictation, after the user says yes to its size |

The worker and the core of Tesseract.js come with the app, never from a CDN.

## Design principles

- **Least privilege:** a page reaches only the calls of `window.app`, not Node; the agents of the chat get only Promptline's tools, their own search of the web and, with a message that brings files, *Read* for the files of the chat, without a shell; the X1 gets only the calls of its cameras, its light and its red dot, the O1 and the C1 only those that read and the one that starts a scan; and the app grants a page no permission but full screen and the microphone.
- **Fail-safe defaults:** the page for phones is off until the user turns it on, an MCP client needs a token that the user allows, a device whose certificate changed must be paired again, and a model or an update whose checksum differs is refused.
- **Complete mediation:** the main process checks every call of a page, the MCP server the token and the arguments of every call, and the phone server the address, the Host and the key of every request.
- **Separation of privilege:** before the X1 moves its head, or the O1 or the C1 starts a scan, a window of its own asks, whose answer the page can neither see nor give.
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
- On a Linux that lets no program of the user make namespaces, as Ubuntu does from 24.04 on, the start script of the AppImage starts Promptline without the sandbox of Chromium, as it couldn't start with it. The pages stay without Node, isolated and under their Content Security Policy there, but a flaw of Chromium itself has one wall less in its way.
- The page for phones speaks plain HTTP in the home network, as [docs/phone.md](phone.md#safety) says: whoever can read the traffic of that network sees the chat and the drawing and could take the key of a phone. It is off until the user turns it on and answers only private addresses.
