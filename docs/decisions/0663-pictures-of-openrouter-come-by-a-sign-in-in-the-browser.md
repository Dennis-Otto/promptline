# Pictures of OpenRouter come by a sign-in in the browser

- Status: accepted
- Date: 2026-12-21

## Context

[Decision 0659](0659-pictures-of-a-key-show-what-they-cost-and-a-budget-limits-them.md) left OpenRouter for a provider of its own, for those who would rather sign in than make a key. OpenRouter signs a desktop app in by OAuth with PKCE: the app opens the page of authorization of OpenRouter with a callback on localhost, at any port, and the user allows it there; the callback brings a code, which with the verifier of the app gives a key of the user's account. Such a key can read what it spent and, where the account lets it, the credit of the account. Its API of images makes Nano Banana 3 and Nano Banana Pro of Google and GPT Image 2.6 of OpenAI with the one key, and its answer says what each request cost.

## Options

1. A field for a key of OpenRouter, as for OpenAI and Google.
2. A sign-in in the browser of the system, by PKCE, with a server for the callback on the loopback of the computer while the sign-in waits, and the field for a key beside it.
3. A sign-in in a window of Electron of its own, whose navigation the app watches for the code.

## Decision

Option 2. `src/main/openrouter-sign-in.ts` makes a verifier of 32 random bytes and a state of 16, listens on 127.0.0.1 and, where it can, on ::1 at the same port, which the system chose, and opens the page of authorization with the challenge of S256, the state, the callback `http://localhost:<port>/callback` and the label *Promptline* for the key. It takes one callback, with its state, trades its code with the verifier for the key, and shows the browser a page in the language of the app that says whether Promptline is signed in. A sign-in waits at most ten minutes, and a new one or the end of the app ends the one before. The key goes into the keychain as every key does, and the field for a key stays beside the button, for a key made on the page of OpenRouter.

Signed in, the settings show what is left of the credit of the account, else what is left of the limit of the key, else what the key spent, with **Add credit**, which opens the page of OpenRouter where the user buys more, and the chat says what credit is left after each job. The list of picture models takes Nano Banana 3, Nano Banana Pro and GPT Image 2.6 through OpenRouter, a request for each draft at 1K, with the cost that the answer of OpenRouter says, else that of its tokens at the rates of `src/shared/picture-models.ts`, and the budget of the month counts them as it counts those of the other keys.

Option 1 alone asks the user to make a key and copy it, which the sign-in spares. Option 3 shows the sign-in in a window that isn't the browser that the user trusts with a password and that holds their passkeys and their sign-ins of Google and GitHub, which OpenRouter offers; [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252), OAuth for native apps, asks for the browser of the system and a callback on the loopback for the same reasons.

## Consequences

- The user signs in with a click and two in the browser, and sees the credit in the settings and after each job, where the keys of OpenAI and Google show only what the app counted.
- While a sign-in waits, a server listens on the loopback of the computer: another program there could call it, but a code gives a key only with the verifier that Promptline alone knows, and the callback is taken only with its state.
- **Remove** in the settings removes the key from Promptline only; the key stays in the account of OpenRouter, under its label *Promptline*, until the user deletes it there.
- OpenRouter adds 5.5 % to each credit bought, as decision 0659 says, so its pictures cost a little more than with a key of the provider.
- No test signs in at OpenRouter or calls its API: the tests sign in against a server of their own and answer as the references of OpenRouter say, so a change of OpenRouter shows only in use.
