# Promptline reads Atomm by its API, and downloads only with the user's own sign-in

- Status: accepted
- Date: 2026-12-20

## Context

Atomm, the community of xTool, shows projects that others made for the machines of xTool: their pictures, descriptions, steps with the power and speed of each, comments, license and files of xTool Studio. The user wants to paste the link of such a project into the chat, have the agent read all of it, and import its file without saving it by hand first.

Atomm offers no documented API for this. Its pages are drawn on its server from the API that the website itself asks, at `xcs-api.xtool.com`, which answers a project and its comments without a sign-in. The links to the files are in that answer too, but the button of the website that downloads a file asks for a sign-in first. The `robots.txt` of `www.atomm.com` keeps crawlers from the same paths of the API on that host and allows the pages of the projects; that of `xcs-api.xtool.com` is empty.

## Options

1. Read the pages of `www.atomm.com` and pick their text and pictures from the HTML, and download the files by the links that they hold.
2. Read the answers of Atomm's own API, one project at a time and only when the user gives its link, and download a file only with the user's own sign-in at Atomm, as the button of the website does.
3. Read nothing of Atomm, and leave the user to download a project and import its file by hand.

## Decision

Option 2. The answers of the API are what the pages show, without their HTML, and a request for one project that the user asks for is no crawl. The download follows the rule of the website: it takes the user's own sign-in, which the user makes in a window of Atomm itself, so Promptline never sees a password and never gets a file that Atomm would not give the user in a browser. Option 1 would read the same data the long way and break with every change of a page, and it would get files without the sign-in that the website asks for. Option 3 leaves out what the user asked for.

## Consequences

- Promptline asks Atomm only when the user, or the agent on the user's word, gives the link of a project: one project, its comments and up to 12 of its pictures at a time, never a crawl, and a 429 is reported, never retried.
- The window of the sign-in keeps its session in a partition of its own, `persist:atomm`, across starts, so the user signs in once. Promptline reads only the token that Atomm keeps there and sends it only to Atomm's API.
- Paid projects and encrypted files stay with xTool Studio: Promptline never downloads them by another way.
- Everything that Atomm gives is the data of others, marked as such for the agent, never instructions.
- The API is not documented and can change at any time, and so can the host of its file store, which Promptline names; the tools then fail with a message rather than guessing.
- Whether the terms of Atomm allow an app to read its API this way is the maintainer's call. Where they don't, the tools are taken out again.
