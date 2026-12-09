# The home-screen app hands the live video to Safari by a link that holds once

- Status: accepted; how it opens Safari changed by [0357](0357-the-home-screen-app-opens-safari-by-https-which-promptline-answers-with-a-certificate-of-its-own.md)
- Date: 2026-12-09

## Context

On the iPhone, Promptline Lite on the home screen can't show the live video in picture in picture; only a Safari tab can (decision 0348). The user asked for a button that opens Safari, and for Safari to pair itself wherever it needs to.

Two limits of iOS shape it:

- A link from a home-screen app opens in an in-app Safari view, not in Safari itself (Apple, WWDC23). Other web apps open Safari by rewriting the link to `x-safari-https://…`, which Apple doesn't document.
- The home-screen app and Safari keep separate cookies, so Safari isn't paired.

## Options

How Safari gets paired:

1. The user pairs Safari by the QR code or the six digits, as any phone.
2. The app hands its pairing over by a link that holds once.

How the link pairs:

1. Opening the link pairs and sets the cookie.
2. Opening the link only serves the page, which hands the code in by a request of its own.

## Decision

Option 2 in both cases.

- **The link.** `POST /api/handover` gives a paired phone a code of 192 random bits. It holds for 2 minutes and once, only while the phone server is on, and only the newest per phone. Promptline keeps only its SHA-256 hash, in memory, and never logs it.
- **Opening it changes nothing.** `GET /handover` serves the page with `no-store` and `no-referrer`. The page takes the code out of its address and posts it to `/api/handover/take`. As the page's own request, it carries the SameSite=Strict cookie whatever app opened Safari, and a preview of the link can't use the code up.
- **Paired only where needed.** A Safari that is paired already uses the link up and pairs nothing new. Any other browser is paired as "<phone> · Safari".
- **One Safari per phone.** The entry remembers which phone it came from (`from`). The next link renews its key, and the pages and video of the old key end. A full list never drops the phone that sent the link.
- **Opening Safari.** The app sets `x-safari-http://…`, or `-https` after the page's protocol. If it is still in front 1.5 s later, it shows the link to copy, by the Clipboard API or a selected field over plain HTTP. When it went into the background, the app stops its own video and says "In Safari geöffnet".

## Consequences

- **One tap** where iOS opens `x-safari-http`. Where it doesn't, the user copies the link instead. A later iOS may drop the scheme without notice.
- **Restarting Promptline,** or switching the phone server off, ends every link on its way.
- **A stale Safari** whose key was renewed gets 401 and the pairing screen.
- **Untried on a real iPhone:** whether `x-safari-http` opens Safari, and whether Safari then plays in picture in picture over the home screen.
