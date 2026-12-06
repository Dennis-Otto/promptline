# Promptline trusts the C1 by the name in its certificate

- Status: accepted
- Date: 2026-12-06

## Context

[0231](0231-promptline-moves-an-xtool-device-only-after-the-user-confirms.md) left the link to the C1 for its first test, as its certificate was thought to be signed by the C1 itself, which Promptline could only trust once at the pairing and pin after.

The test on a C1 on 6 December 2026 showed otherwise. Its Connect service on port 23333 shows a certificate of Let's Encrypt for `<serial>.xtooldevice.com`, the serial number of the C1 in lower case, which Node checks against the roots that it knows. Let's Encrypt issues certificates for 90 days, so the C1 shows a new one every few weeks, with a new key. Only xTool can get certificates for names under `xtooldevice.com`, but every xTool device has one, for its own name.

## Options

1. Trust the first certificate at the pairing and pin its fingerprint. A renewed certificate then breaks the link every few weeks, and the user would have to press the button of the C1 again.
2. Check the certificate against the public roots, and pin the name `<serial>.xtooldevice.com` at the pairing, where it must name the serial number that the C1 gives.
3. Accept any certificate on the network of the user, which lets any device there pose as the C1.

## Decision

Option 2. At the pairing, Promptline accepts a certificate that is valid for a single name under `xtooldevice.com`, then requires that name to be the serial number that the C1 gives over the same connection, and keeps it with the token of the pairing. Every later connection asks the C1 for exactly that name and checks the certificate against it, so a renewed certificate passes and another device doesn't.

## Consequences

- The link outlives the renewals of the certificate without a new pairing.
- Another device in the network can't pose as the C1, not even another xTool device, whose certificate names another serial number.
- A C1 whose certificate has run out, because it was offline for months, is refused until it has renewed it online; so is a C1 that xTool gives another domain or authority, which then needs a release of Promptline.
- The token of the pairing is sealed by the keychain of the system, as the keys of the providers of pictures are; where the system can't seal it, Promptline doesn't keep it.
