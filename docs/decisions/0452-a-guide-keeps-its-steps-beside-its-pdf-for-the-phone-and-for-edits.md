# A guide keeps its steps beside its PDF, for the phone and for edits

- Status: accepted
- Date: 2026-12-13

## Context

`make_assembly_guide` made a PDF and nothing else ([0360](0360-assembly-guides-and-downloads-in-the-chat.md)). The user wanted two more things.

- **The phone.** Promptline Lite should show a guide step by step: one step a screen, its pictures large to zoom, the step's parts, a tick per step, and a resume where the user left off.
- **Edits.** The user should edit a guide by hand in the window, and the chat should edit one without making it anew.

Both need the steps, the parts and the pictures of a guide. A PDF holds them only as a page to print.

## Options

1. **Read the PDF.** The phone would show the PDF's pages, and an edit would start from text taken out of the PDF. The pictures and the steps come back only in a lossy form.
2. **Keep the guide in the project.** The document would hold every guide with its pictures. A project would grow by its photos, and a guide made in one tab would belong to that tab's drawing only.
3. **Keep the guide beside its PDF.** In the PDF's own temporary folder: `guide.json` with what it is made of, and `pictures/` with each picture named by a key of its bytes. The chat marks the download as a guide.

## Decision

Option 3.

- **What it keeps.** The title and other texts, the language, the tools, the cover by its picture, the drawing of the design, the parts with their letters and outlines, and each step with its text, parts, pictures, tip and caution. A picture shown by two steps is kept once, as its key is its bytes.
- **The phone.** The phone's server reads the guide by the key in the link of its PDF, and serves it, its pictures and the outlines of its parts, each behind the cookie. The phone keeps its ticks and its step per guide version in localStorage, so a new version starts afresh.
- **Edits.** The window's sheet and `edit_assembly_guide` start from the kept guide. They check it by the rules of `make_assembly_guide` and make the PDF again as a new version with its date, named by its title. The rules live once, in `guideRefusals` and `editRefusals` in `src/shared/assembly-guide.ts`, for the tool, the main process and the sheet.
- **What is read.** Only a guide that the chat offered is read, and only its `guide.json` and the pictures that it names by their keys. A guide is read from its files on disk, so a chat that comes back, as after a start of the app, has its guides while their folder is there.

## Consequences

- A guide made before this version has no `guide.json`. It downloads and opens as before, without **Step by Step** or **Edit**; `make_assembly_guide` makes it anew.
- The files of a guide lie in the temporary folder, as its PDF does. Where the system clears that folder, the guide is gone with its PDF.
- A guide edited by hand takes only pictures of the chat. A new 3D view comes from the agent, which then edits the guide with it.
