# The home-screen app opens Safari by HTTPS, which Promptline answers with a certificate of its own

- Status: accepted
- Date: 2026-12-09

## Context

Decision 0350 opened Safari from the home-screen app by `x-safari-http://…`, as the phone server speaks plain HTTP. On a real iPhone, iOS answered *Safari cannot open the page, because the address is invalid*. iOS hands only `x-safari-https://…` to Safari; there is no `x-safari-http`. Neither is documented by Apple.

The phone server runs in a home network, at an address such as 192.168.x.y. No public certificate authority signs a certificate for such an address, so any HTTPS there needs a certificate that Safari doesn't trust.

## Options

1. **An HTTPS bridge.** Promptline also listens with HTTPS, with a certificate that it makes itself. The link opens it, and it sends Safari on to the page over HTTP. Safari warns about the certificate the first time.
2. **Only the link to copy.** No attempt to open Safari: the button copies the link, and the user pastes it into Safari.
3. **Safari paired by hand.** No link: the user opens Promptline in Safari by the QR code and keeps the tab.
4. **The whole page over HTTPS.** Every phone would see the warning, not only the one that opens Safari, and the page, the chat and the video would all go through a certificate that the phone doesn't trust.

## Decision

Option 1, as the user chose it.

- **Its own port.** The bridge listens on the port after the page's, 47324 where the page has 47323, or the next free one. The page's port stays plain HTTP, as every phone and the app already use it.
- **It only sends on.** It answers `GET /handover?c=<code>` with a 302 to `http://<the address the phone reached>:<the page's port>/handover?c=<code>`, with `no-store` and `no-referrer`. Anything else is a 404. It takes only devices with a private address, and a code of 16 to 64 letters, digits, `-` and `_`. It names no address from a header and uses no code up: the page does that as in 0350.
- **The certificate.** A P-256 key and a certificate signed by itself, as iOS takes one for a server: 397 days, `serverAuth`, not a CA, and `promptline.local` with the computer's home addresses in its subjectAltName. It is made with Node's own crypto, without a new dependency, and kept in `phone-certificate.json` with the user's data. A new one is made 30 days before the end, or where the file is broken. Not for a new address: Safari warns about a certificate that nobody signed whatever it names, and the address of WSL or Hyper-V, new after each start of Windows, would make it warn every time.
- **The link.** `POST /api/handover` also gives the bridge's port. The page opens `x-safari-https://<host>:<port>/handover?c=…`, and offers the HTTP link to copy as before. Without a bridge, the page offers the link to copy at once, without the error of iOS.
- **The warning.** The Safari block says once, below the button, that Safari warns the first time: *Show Details*, then *visit this website*.
- **Nothing breaks the page.** Where the certificate or every port fails, there is no bridge, and the phone server runs as before.

## Consequences

- **Safari opens with one tap,** after three taps through the warning the first time. Safari remembers the exception for a while, then asks again.
- **A second port** in the firewall: Windows and macOS allow it by the rule for the app, as for the page's port.
- **A private key** in the user's data. It guards only the redirect, which sends Safari to the plain HTTP page anyway.
- **iOS may drop `x-safari-https`** without notice, as it isn't documented. The link to copy stays.
- **Untried on a real iPhone:** the warning's exact steps, and that Safari then follows the redirect to HTTP.
